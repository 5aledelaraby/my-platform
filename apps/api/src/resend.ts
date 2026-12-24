// One order per send. On a weak connection the order can be stored while its answer never reaches the phone: the page
// says it could not be sent, she presses again, and without this the shop had two orders and two belts taken from stock.
// The cart now names each distinct order it sends (`requestId`, a random number) and repeats that number only when it
// sends exactly the same order again. The order's own number is made from it, so the second send finds the first order
// and gets it back: nothing is stored, counted or announced twice. No table or column was needed.
import { generateOrderId } from "@platform/commerce";
import type { Order, ValidOrderRequest } from "@platform/commerce";
import type { OrderRepository, StoredOrder } from "./repository.ts";

const REQUEST_ID = /^[A-Za-z0-9-]{16,64}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The bytes an order's number is made from, or null when the request names no usable `requestId` (an older page). */
export async function orderSeed(requestId: unknown): Promise<Uint8Array | null> {
  if (typeof requestId !== "string" || !REQUEST_ID.test(requestId)) return null;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(requestId)));
}

/** True when the stored order is what this request asks for: the same customer, belts, delivery, payment and code. */
export function sameOrder(stored: Order, asked: ValidOrderRequest): boolean {
  const key = (c: ValidOrderRequest["customer"], items: ReadonlyArray<{ id: string; quantity: number }>, rest: readonly (string | undefined)[]) =>
    JSON.stringify([c.name, c.phone, c.governorate ?? "", c.address ?? "", c.notes ?? "", items.map((i) => [i.id, i.quantity]), rest.map((r) => r ?? "")]);
  return (
    key(stored.customer, stored.items.map((i) => ({ id: i.productId, quantity: i.quantity })), [stored.shippingMethod, stored.paymentMethod, stored.promoCode]) ===
    key(asked.customer, asked.items, [asked.shippingMethod, asked.paymentMethod, asked.promoCode])
  );
}

/**
 * The order an earlier send with the same seed stored, today or yesterday (an order's number carries its day). Null when
 * there is none, when it is not the same order (someone else's number would show nothing of it), or when the owner has
 * cancelled it meanwhile: then she is ordering again.
 */
export async function earlierOrder(repository: OrderRepository, seed: Uint8Array, asked: ValidOrderRequest, now: Date): Promise<StoredOrder | null> {
  const days = [now, new Date(now.getTime() - DAY_MS)];
  const found = await Promise.all(days.map((day) => repository.getOrder(generateOrderId(day, seed))));
  return found.find((o) => o !== null && o.status !== "cancelled" && sameOrder(o, asked)) ?? null;
}
