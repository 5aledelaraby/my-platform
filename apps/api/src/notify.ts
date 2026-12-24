// Telegram messages for the owner: a new order, and every status change made in the admin. Sent AFTER the
// change is stored; a failure here never fails the order or the change.
import { formatEgp, formatUsd } from "@platform/commerce";
import type { Order, OrderStatus } from "@platform/commerce";
import type { PaymentNews } from "./payments.ts";

export type Notifier = (order: Order) => Promise<void>;
export type StatusNotifier = (order: Order, from: OrderStatus, to: OrderStatus) => Promise<void>;
/** Sends one plain-text message to the owner's chat. */
export type MessageSender = (text: string) => Promise<void>;

const SHIPPING_AR = { standard: "عادي", express: "سريع", pickup: "استلام من المقر" } as const;
const PAYMENT_AR = { cod: "الدفع عند الاستلام", instapay: "InstaPay (تحويل يدوي)", paypal: "PayPal بالدولار (لسه ما اتدفعش، هيوصلك تأكيد لما يتدفع)" } as const;
/** Same words as the admin page. */
const STATUS_AR: Record<OrderStatus, string> = { new: "جديد", confirmed: "اتأكد", shipped: "اتشحن", delivered: "اتسلم", cancelled: "ملغي" };
const TELEGRAM_MAX = 4000; // Telegram's limit is 4096 characters per message.

const cairoTime = (date: Date) =>
  new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(date);
const capped = (text: string) => (text.length > TELEGRAM_MAX ? `${text.slice(0, TELEGRAM_MAX - 1)}…` : text);

/** Plain text (no Markdown/HTML parse mode), so customer text can never change the formatting. */
export function formatOrderMessage(order: Order): string {
  const c = order.customer;
  const t = order.totals;
  const lines = [
    // The marker sets an order apart from the visit notices in the same chat (2026-12-01).
    `🛍️ طلب جديد ${order.id}`,
    cairoTime(new Date(order.createdAt)),
    "",
    `الاسم: ${c.name}`,
    `الموبايل: ${c.phone}`,
    `واتساب: https://wa.me/2${c.phone}`,
    ...(order.shippingMethod === "pickup"
      ? ["📍 استلام من المقر: كلّمها واتفقوا على المكان والميعاد"]
      : [`المحافظة: ${c.governorate}`, `العنوان: ${c.address}`]),
    ...(c.notes ? [`ملاحظات: ${c.notes}`] : []),
    "",
    ...order.items.map((i) => `- ${i.name} (${i.productId}) × ${i.quantity} = ${formatEgp(i.lineTotal)} ج`),
    "",
    `الأحزمة: ${formatEgp(t.subtotal)} ج`,
    ...(t.discount > 0 ? [`الخصم${order.promoCode ? ` (كود ${order.promoCode})` : ""}: -${formatEgp(t.discount)} ج`] : []),
    `الشحن (${SHIPPING_AR[order.shippingMethod]}): ${t.shipping === 0 ? "مجاني" : `${formatEgp(t.shipping)} ج`}`,
    `الإجمالي: ${formatEgp(t.total)} ج`,
    `الدفع: ${PAYMENT_AR[order.paymentMethod]}`,
  ];
  return capped(lines.join("\n"));
}

/** A status change made in the admin: who the order is for and how to reach her, without the full order again. */
/**
 * A status change. When the order is delivered and `reviewUrl` is given, the message ends with the review link to
 * forward to the customer (ADR 0024).
 */
export function formatStatusMessage(order: Order, from: OrderStatus, to: OrderStatus, at: Date, reviewUrl?: string): string {
  const c = order.customer;
  const lines = [
    `📦 الطلب ${order.id}: ${STATUS_AR[from]} ← ${STATUS_AR[to]}`,
    cairoTime(at),
    "",
    `الاسم: ${c.name}`,
    `الموبايل: ${c.phone}`,
    `واتساب: https://wa.me/2${c.phone}`,
    `الإجمالي: ${formatEgp(order.totals.total)} ج`,
    ...(to === "cancelled" ? ["", "أي كمية كانت محجوزة للطلب ده رجعت للمخزون."] : []),
    ...(to === "delivered" && reviewUrl ? ["", "ابعت للعميلة لينك التقييم (بيتنشر بعد موافقتك):", reviewUrl] : []),
  ];
  return capped(lines.join("\n"));
}

const PAYMENT_TITLE: Record<PaymentNews, (id: string) => string> = {
  paid: (id) => `✅ اتدفع بـ PayPal: الطلب ${id}`,
  pending: (id) => `⏳ PayPal لسه بيراجع دفع الطلب ${id}`,
  declined: (id) => `❌ PayPal رفض دفع الطلب ${id}، ومفيش فلوس وصلت`,
  unpaid: (id) => `⌛ العميلة ما كملتش دفع الطلب ${id} على PayPal`,
  partly_refunded: (id) => `↩️ رجع جزء من فلوس الطلب ${id} على PayPal`,
  refunded: (id) => `↩️ فلوس الطلب ${id} رجعت للعميلة على PayPal`,
  reversed: (id) => `⚠️ PayPal سحب فلوس الطلب ${id} (اعتراض أو مشكلة في الدفع)`,
  unmatched: (id) => `⚠️ وصل دفع على PayPal للطلب ${id} بعملية غير المتسجلة عندنا`,
};
const STOCK_HELD = "الأحزمة لسه محجوزة للطلب ده. اتفق معاها على طريقة دفع تانية، أو الغي الطلب من الإدارة علشان الكمية ترجع للمخزون.";
const CHECK_PAYPAL = "افتح حساب PayPal وشوف العملية.";

/** What the owner has to do about it, if anything. The order's status and the stock never change by themselves. */
function paymentNextStep(news: PaymentNews, status: OrderStatus): string | null {
  if (news === "paid") {
    return status === "cancelled" ? "⚠️ الطلب ده ملغي وكميته رجعت للمخزون، والفلوس وصلت بعد الإلغاء. رجّع الفلوس من حساب PayPal، أو كلّم العميلة." : null;
  }
  if (news === "pending") return "افتح حساب PayPal وشوف العملية قبل ما تشحن. هتوصلك رسالة أول ما PayPal يخلص.";
  if (news === "declined" || news === "unpaid") return STOCK_HELD;
  if (news === "refunded" || news === "partly_refunded") return status === "new" || status === "confirmed" ? "لو الطلب مش هيتشحن، الغيه من الإدارة علشان الكمية ترجع للمخزون." : null;
  if (news === "unmatched") return `${CHECK_PAYPAL} الطلب ما اتعلّمش مدفوع لوحده.`;
  return `${CHECK_PAYPAL} لو الطلب لسه ما اتشحنش، ما تشحنهوش قبل ما تتأكد.`;
}

/** What became of an order's PayPal payment (ADR 0014, ADR 0026). */
export function formatPaymentMessage(
  order: Order & { paypal?: { usdCents: number | null; captureId: string | null } },
  news: PaymentNews,
  at: Date,
): string {
  const c = order.customer;
  const usd = order.paypal?.usdCents;
  const next = paymentNextStep(news, order.status);
  const lines = [
    PAYMENT_TITLE[news](order.id),
    cairoTime(at),
    "",
    `الاسم: ${c.name}`,
    `الموبايل: ${c.phone}`,
    `المبلغ: ${usd ? `$${formatUsd(usd)}` : "-"} (الطلب ${formatEgp(order.totals.total)} ج)`,
    ...(news !== "unpaid" && order.paypal?.captureId ? [`رقم العملية في PayPal: ${order.paypal.captureId}`] : []),
    ...(next ? ["", next] : []),
  ];
  return capped(lines.join("\n"));
}

/**
 * Sends the message to one Telegram chat with the Bot API. The token stays inside this function:
 * it is part of the request URL, so the URL is never logged and errors carry only the HTTP status.
 */
export function telegramSender(token: string, chatId: string, fetchImpl: typeof fetch = fetch): MessageSender {
  return async (text) => {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    if (!res.ok) throw new Error(`telegram_http_${res.status}`);
  };
}

/** New-order messages over Telegram. */
export function telegramNotifier(token: string, chatId: string, fetchImpl: typeof fetch = fetch): Notifier {
  const send = telegramSender(token, chatId, fetchImpl);
  return (order) => send(formatOrderMessage(order));
}

/** First line of every Telegram message about a staging (test) order, so it is never taken for a real one. */
export const STAGING_TAG = "🧪 تجربة من موقع الـ staging، مش طلب حقيقي";

/** Puts the staging tag above every message this sender sends. */
export function tagged(send: MessageSender, tag: string): MessageSender {
  return (text) => send(`${tag}\n\n${text}`);
}

