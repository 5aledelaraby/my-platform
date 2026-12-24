// PayPal's webhook (ADR 0026): PayPal calls POST /api/paypal/webhook when a held payment is taken or declined, and when
// one is refunded or reversed. The message is only a nudge: after its signature is checked, the payment itself is read
// from PayPal and stored by payments.ts, so repeated, late, reordered or forged messages cannot change an order wrongly.
import { isRecord } from "./http.ts";
import type { WebhookHeaders } from "./paypal.ts";
import { canMovePayment } from "./payments.ts";
import type { PaypalStatus, SyncResult } from "./payments.ts";

/** The messages this app acts on, and the state each one announces. The rest are answered 200 and ignored. */
const ANNOUNCES: Record<string, PaypalStatus> = {
  "PAYMENT.CAPTURE.PENDING": "PENDING",
  "PAYMENT.CAPTURE.COMPLETED": "COMPLETED",
  "PAYMENT.CAPTURE.DECLINED": "DECLINED",
  "PAYMENT.CAPTURE.DENIED": "DECLINED",
  "PAYMENT.CAPTURE.REFUNDED": "PARTIALLY_REFUNDED",
  "PAYMENT.CAPTURE.REVERSED": "REVERSED",
};

/** PayPal's messages are a few KB; anything far bigger is not one. */
export const MAX_WEBHOOK_BYTES = 64 * 1024;

export interface WebhookEvent {
  /** What the message says happened; null for a message this app does not use. */
  announces: PaypalStatus | null;
  /** Our order id (custom_id), PayPal's order id and the payment's (capture's) id, as far as the message has them. */
  orderId: string | null;
  paypalOrderId: string | null;
  captureId: string | null;
}

const PAYPAL_ID = /^[A-Z0-9]{8,40}$/;
const paypalId = (v: unknown): string | null => (typeof v === "string" && PAYPAL_ID.test(v) ? v : null);

/** The message's own facts, or null when it is not a PayPal message at all. */
export function readWebhookEvent(raw: string): WebhookEvent | null {
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(body) || typeof body["event_type"] !== "string" || !isRecord(body["resource"])) return null;
  const type = body["event_type"];
  const resource = body["resource"];
  // A payment links "up" to its PayPal order; a refund links "up" to the payment it gives back.
  const links = Array.isArray(resource["links"]) ? resource["links"].filter(isRecord) : [];
  const up = links.find((l) => l["rel"] === "up")?.["href"];
  const [, parent, parentId] = (typeof up === "string" && /\/(captures|orders)\/([A-Z0-9]{8,40})$/.exec(up)) || [];
  const extra = isRecord(resource["supplementary_data"]) && isRecord(resource["supplementary_data"]["related_ids"]) ? resource["supplementary_data"]["related_ids"] : {};
  return {
    announces: Object.hasOwn(ANNOUNCES, type) ? ANNOUNCES[type]! : null,
    orderId: typeof resource["custom_id"] === "string" ? resource["custom_id"] : null,
    paypalOrderId: paypalId(extra["order_id"]) ?? (parent === "orders" ? parentId! : null),
    captureId: parent === "captures" ? parentId! : (paypalId(extra["capture_id"]) ?? paypalId(resource["id"])),
  };
}

/** PayPal's signature headers, or null when one is missing or longer than PayPal allows. */
export function webhookHeaders(headers: Headers): WebhookHeaders | null {
  const get = (name: string, max: number) => {
    const value = headers.get(name) ?? "";
    return value.length > 0 && value.length <= max ? value : null;
  };
  const authAlgo = get("paypal-auth-algo", 100);
  const certUrl = get("paypal-cert-url", 500);
  const transmissionId = get("paypal-transmission-id", 50);
  const transmissionSig = get("paypal-transmission-sig", 500);
  const transmissionTime = get("paypal-transmission-time", 100);
  return authAlgo && certUrl && transmissionId && transmissionSig && transmissionTime ? { authAlgo, certUrl, transmissionId, transmissionSig, transmissionTime } : null;
}

/** True when PayPal's own records do not show yet what its message says, so the message must be sent again later. */
export const behindMessage = (found: SyncResult, announced: PaypalStatus): boolean =>
  found === "none" || (found !== "unclear" && canMovePayment(found, announced));
