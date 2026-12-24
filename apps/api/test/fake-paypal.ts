// Test helper: a stand-in for PayPal's REST API, answered at the network (fetch) level, so the real client, webhook
// and hourly check run as they do in production. It signs webhook messages the way PayPal documents it: RSA-SHA256 over
// "transmission id|time|webhook id|CRC32 of the body", and its verify endpoint checks the exact bytes it was sent back.
import { createSign, createVerify, generateKeyPairSync } from "node:crypto";
import { crc32 } from "node:zlib";

export type CaptureStatus = "COMPLETED" | "PENDING" | "DECLINED" | "PARTIALLY_REFUNDED" | "REFUNDED";
interface Payment {
  id: string;
  status: CaptureStatus;
}
interface PaypalOrder {
  id: string;
  status: string;
  customId: string;
  value: string;
  payment: Payment | null;
}

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const signed = (id: string, time: string, webhookId: string, raw: string) => `${id}|${time}|${webhookId}|${crc32(raw)}`;

export function fakePaypalServer(host = "https://api-m.paypal.com") {
  const orders = new Map<string, PaypalOrder>();
  const calls: string[] = [];
  const telegram: string[] = [];
  let n = 0;
  let nextCapture: CaptureStatus = "COMPLETED";
  let down = false;

  const paymentJson = (o: PaypalOrder) => ({
    id: o.payment!.id,
    status: o.payment!.status,
    custom_id: o.customId,
    amount: { currency_code: "USD", value: o.value },
    supplementary_data: { related_ids: { order_id: o.id } },
    links: [{ rel: "self", href: `${host}/v2/payments/captures/${o.payment!.id}` }, { rel: "up", href: `${host}/v2/checkout/orders/${o.id}` }],
  });
  const orderJson = (o: PaypalOrder) => ({
    id: o.id,
    status: o.status,
    purchase_units: [{ custom_id: o.customId, amount: { currency_code: "USD", value: o.value }, ...(o.payment ? { payments: { captures: [paymentJson(o)] } } : {}) }],
  });
  const answer = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));

  const fetchImpl = ((input: string | URL, init: RequestInit = {}) => {
    const url = String(input);
    if (url.startsWith("https://api.telegram.org/")) {
      telegram.push((JSON.parse(String(init.body)) as { text: string }).text);
      return answer(200, {});
    }
    // The site watch's own checks: the site is up.
    if (!url.startsWith(host)) return Promise.resolve(new Response("ok"));
    const path = url.slice(host.length);
    calls.push(`${init.method ?? "GET"} ${path}`);
    if (down) return answer(503, {});
    if (path === "/v1/oauth2/token") return answer(200, { access_token: "tok" });
    if (path === "/v1/notifications/verify-webhook-signature") {
      const text = String(init.body);
      const f = JSON.parse(text) as Record<string, string>;
      const raw = text.slice(text.indexOf('"webhook_event":') + '"webhook_event":'.length, -1);
      const ok = createVerify("RSA-SHA256").update(signed(f["transmission_id"]!, f["transmission_time"]!, f["webhook_id"]!, raw)).verify(publicKey, f["transmission_sig"]!, "base64");
      return answer(200, { verification_status: ok ? "SUCCESS" : "FAILURE" });
    }
    if (path === "/v2/checkout/orders") {
      const unit = (JSON.parse(String(init.body)) as { purchase_units: [{ custom_id: string; amount: { value: string } }] }).purchase_units[0];
      const id = `ORDER${String(++n).padStart(6, "0")}`;
      orders.set(id, { id, status: "CREATED", customId: unit.custom_id, value: unit.amount.value, payment: null });
      return answer(201, orderJson(orders.get(id)!));
    }
    const [, kind, id, capture] = /^\/v2\/(?:checkout|payments)\/(orders|captures)\/([A-Z0-9]+)(\/capture)?$/.exec(path) ?? [];
    const found = kind === "orders" ? orders.get(id!) : [...orders.values()].find((o) => o.payment?.id === id);
    if (!found) return answer(404, { name: "RESOURCE_NOT_FOUND", details: [{ issue: "INVALID_RESOURCE_ID" }] });
    if (capture) {
      found.status = "COMPLETED";
      found.payment = { id: `PAY${found.id}`, status: nextCapture };
    }
    return answer(200, kind === "orders" ? orderJson(found) : paymentJson(found));
  }) as unknown as typeof fetch;

  const byCustom = (orderId: string) => [...orders.values()].filter((o) => o.customId === orderId).at(-1)!;
  return {
    fetchImpl,
    orders,
    calls,
    /** Every Telegram message sent, in order. */
    telegram,
    approve: (id: string) => (orders.get(id)!.status = "APPROVED"),
    /** What the next capture ends as. */
    onCapture: (status: CaptureStatus) => (nextCapture = status),
    /** PayPal changes its mind about our order's latest payment. */
    settle: (orderId: string, status: CaptureStatus) => (byCustom(orderId).payment!.status = status),
    setDown: (value: boolean) => (down = value),
    /** PayPal's message about our order's latest payment, signed for `webhookId`. */
    message(type: string, orderId: string, webhookId: string, url: string): Request {
      const o = byCustom(orderId);
      // A refund message describes the refund, and points "up" to the payment.
      const refund = { id: `REF${o.id}`, status: "COMPLETED", amount: { currency_code: "USD", value: o.value }, links: [{ rel: "up", href: `${host}/v2/payments/captures/${o.payment!.id}` }] };
      const resource = type.endsWith("REFUNDED") || type.endsWith("REVERSED") ? refund : paymentJson(o);
      // Spacing PayPal is free to use: verifying a re-written body would fail.
      return signedRequest(JSON.stringify({ id: `WH-${++n}`, event_type: type, resource }, null, 1), webhookId, url);
    },
    signedRequest,
  };

  function signedRequest(raw: string, webhookId: string, url: string): Request {
    const id = `t-${++n}`;
    const time = "2026-12-25T10:00:00Z";
    const sig = createSign("RSA-SHA256").update(signed(id, time, webhookId, raw)).sign(privateKey, "base64");
    return new Request(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "PAYPAL-AUTH-ALGO": "SHA256withRSA",
        "PAYPAL-CERT-URL": "https://api.paypal.com/v1/notifications/certs/CERT-1",
        "PAYPAL-TRANSMISSION-ID": id,
        "PAYPAL-TRANSMISSION-SIG": sig,
        "PAYPAL-TRANSMISSION-TIME": time,
      },
      body: raw,
    });
  }
}
