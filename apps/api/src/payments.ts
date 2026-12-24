// The life of a PayPal payment after the customer pays (ADR 0026). PayPal may hold a payment for hours or days
// ("PENDING": an eCheck, a review), then take it, decline it, or later refund it. Three things learn about it: the
// customer's own page (handler.ts), PayPal's webhook (webhook.ts) and the hourly check (reconcilePayments below). All
// three end in recordPayment, and none trusts a message about the payment: the state is always read from PayPal itself.
//
// Safe to run twice, late or out of order: a payment only moves forward (RANK), the move is one conditional UPDATE, and
// only the caller whose UPDATE changed the row tells the owner. Nothing here takes, returns or sends money, changes an
// order's status or touches the stock: those stay the owner's decisions in the admin.
import { errorLabel } from "./http.ts";
import type { PaypalApi, PaypalOrderInfo } from "./paypal.ts";
import type { OrderRepository, PaymentResult, StoredOrder } from "./repository.ts";

export type PaypalStatus = "PENDING" | "COMPLETED" | "DECLINED" | "ABANDONED" | "PARTIALLY_REFUNDED" | "REFUNDED" | "REVERSED";

/** A payment moves only to a higher rank, so a late or repeated answer never undoes a newer one. */
const RANK: Record<PaypalStatus, number> = {
  ABANDONED: 1,
  PENDING: 2,
  DECLINED: 3,
  COMPLETED: 4,
  PARTIALLY_REFUNDED: 5,
  REFUNDED: 6,
  REVERSED: 6,
};
const STATUSES = Object.keys(RANK) as PaypalStatus[];

export const isPaypalStatus = (v: unknown): v is PaypalStatus => typeof v === "string" && (STATUSES as string[]).includes(v);
export const canMovePayment = (from: PaypalStatus | null, to: PaypalStatus): boolean => (from ? RANK[from] : 0) < RANK[to];
/** The states `to` may replace, besides "nothing known yet". */
export const replacedBy = (to: PaypalStatus): PaypalStatus[] => STATUSES.filter((s) => canMovePayment(s, to));
/** True when the customer's money was taken at some point, even if it was given back later. */
export const moneyTaken = (status: PaypalStatus): boolean => RANK[status] >= RANK.COMPLETED;

/** PayPal's capture status as this app keeps it; null for one we do not know. */
export function paypalStatusOf(captureStatus: string): PaypalStatus | null {
  if (captureStatus === "FAILED" || captureStatus === "DENIED") return "DECLINED";
  return isPaypalStatus(captureStatus) && captureStatus !== "ABANDONED" ? captureStatus : null;
}

/** What the owner is told. "unmatched": money came in for an order through a PayPal order that is not the recorded one. */
export type PaymentNews = "paid" | "pending" | "declined" | "unpaid" | "partly_refunded" | "refunded" | "reversed" | "unmatched";
const NEWS: Record<PaypalStatus, PaymentNews> = {
  PENDING: "pending",
  COMPLETED: "paid",
  DECLINED: "declined",
  ABANDONED: "unpaid",
  PARTIALLY_REFUNDED: "partly_refunded",
  REFUNDED: "refunded",
  REVERSED: "reversed",
};
export type PaymentNotifier = (order: StoredOrder, news: PaymentNews) => Promise<void>;

export interface PaymentDeps {
  repository: OrderRepository;
  now: () => Date;
  notifyPayment?: PaymentNotifier;
  /** Short labels only, never request or customer data. */
  reportError?: (name: string) => void;
  /** Keeps a message going after the response (Workers `ctx.waitUntil`). Without it the message is awaited. */
  waitUntil?: (work: Promise<unknown>) => void;
}

/** Tells the owner; a message that fails never fails the payment. */
export async function tellOwner(deps: PaymentDeps, order: StoredOrder, news: PaymentNews): Promise<void> {
  if (!deps.notifyPayment) return;
  const sent = deps.notifyPayment(order, news).catch((error: unknown) => deps.reportError?.(`notify_failed:${errorLabel(error)}`));
  if (deps.waitUntil) deps.waitUntil(sent);
  else await sent;
}

/** Stores what PayPal says about an order's payment and, only when that is new, tells the owner. */
export async function recordPayment(deps: PaymentDeps, order: StoredOrder, status: PaypalStatus, captureId: string | null): Promise<PaymentResult> {
  const paypal = order.paypal;
  if (!paypal) return "not_found";
  const now = deps.now().toISOString();
  const result = await deps.repository.recordPayment(order.id, { paypalOrderId: paypal.orderId, status, captureId }, now);
  if (result !== "recorded") return result;
  // No money came in: worth a message only while the order still holds its belts and waits for the owner.
  const open = order.status === "new" || order.status === "confirmed";
  if ((status === "DECLINED" || status === "ABANDONED") && !open) return result;
  const updated: StoredOrder = {
    ...order,
    paypal: { ...paypal, status, captureId: captureId ?? paypal.captureId, paidAt: paypal.paidAt ?? (moneyTaken(status) ? now : null) },
  };
  await tellOwner(deps, updated, NEWS[status]);
  return result;
}

/** The payment is for this order, in dollars, for the amount recorded when PayPal was opened. */
export const matchesOrder = (order: StoredOrder, info: PaypalOrderInfo): boolean =>
  info.customId === order.id && info.currency === "USD" && info.cents === order.paypal?.usdCents;

const notFoundAtPaypal = (error: unknown): boolean => error instanceof Error && error.message.startsWith("paypal_http_404");

/** The order's payment as PayPal has it now; null when PayPal no longer knows the PayPal order (never paid, expired). */
export async function readPayment(api: PaypalApi, paypal: NonNullable<StoredOrder["paypal"]>): Promise<PaypalOrderInfo | null> {
  if (paypal.captureId) return api.getCapture(paypal.captureId);
  if (!paypal.orderId) return null;
  try {
    return await api.getOrder(paypal.orderId);
  } catch (error) {
    if (notFoundAtPaypal(error)) return null;
    throw error;
  }
}

/** What a check found: the payment's state, "none" (no payment was taken) or "unclear" (left as it is, and logged). */
export type SyncResult = PaypalStatus | "none" | "unclear";

/**
 * Reads the payment from PayPal and stores it. `reversed`: a verified webhook said PayPal took the money back (a
 * dispute); PayPal's capture has no status of its own for that.
 */
export async function syncPayment(deps: PaymentDeps, api: PaypalApi, order: StoredOrder, reversed = false): Promise<SyncResult> {
  if (!order.paypal) return "none";
  const info = await readPayment(api, order.paypal);
  if (!info?.capture) return "none";
  if (!matchesOrder(order, info)) {
    deps.reportError?.("paypal_mismatch");
    return "unclear";
  }
  const status = reversed ? "REVERSED" : paypalStatusOf(info.capture.status);
  if (!status) {
    deps.reportError?.(`paypal_capture_unexpected:${info.capture.status.replace(/[^A-Z_]/g, "").slice(0, 30)}`);
    return "unclear";
  }
  await recordPayment(deps, order, status, info.capture.id);
  return status;
}

/** A customer who has not paid by then did not finish: the owner is told once, and the order waits for his decision. */
export const UNPAID_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * The hourly check: every PayPal order whose payment is not settled is read again from PayPal, the longest unchecked
 * first, at most `limit` a run (Workers Free allows 50 outside requests a run). It catches what the webhook missed and
 * works without one. One order's failure never stops the others.
 */
export async function reconcilePayments(deps: PaymentDeps, api: PaypalApi, limit: number): Promise<{ checked: number; failed: number }> {
  const now = deps.now();
  const unpaidBefore = new Date(now.getTime() - UNPAID_AFTER_MS).toISOString();
  const ids = await deps.repository.openPayments({ unpaidBefore, limit });
  let failed = 0;
  for (const id of ids) {
    try {
      const order = await deps.repository.getOrder(id);
      if (!order?.paypal) continue;
      const found = await syncPayment(deps, api, order);
      if (found === "none" && order.createdAt < unpaidBefore) await recordPayment(deps, order, "ABANDONED", null);
    } catch (error) {
      failed += 1;
      deps.reportError?.(`paypal_check_failed:${paymentErrorLabel(error)}`);
    }
    // Also after a failure, so one order PayPal cannot answer for never keeps the others waiting.
    await deps.repository.touchPayment(id, now.toISOString()).catch((error: unknown) => deps.reportError?.(`paypal_check_failed:${errorLabel(error)}`));
  }
  return { checked: ids.length, failed };
}

/** paypal.ts errors are fixed labels (status and PayPal's issue name), safe to log; any other message is not. */
export const paymentErrorLabel = (error: unknown): string =>
  error instanceof Error && /^paypal_[a-z0-9_A-Z]{1,60}$/.test(error.message) ? error.message : errorLabel(error);
