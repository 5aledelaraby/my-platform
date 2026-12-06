// Verified reviews (ADR 0024): only a delivered order's customer (order number + phone) reviews a belt from it, once;
// nothing shows until the owner approves; the site gets approved reviews only, with their count and average.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHIPPING, lookupProduct } from "@platform/commerce";
import { createHandler, d1Repository, formatReviewMessage, formatStatusMessage, memoryRepository, parseReview } from "../src/index.ts";
import type { HandlerDeps, NewReview } from "../src/index.ts";
import { sqliteD1 } from "./sqlite-d1.ts";

const ORIGIN = "https://vicuna-eg.com";
const NOW = new Date("2026-12-06T10:00:00Z");

async function setup(overrides: Partial<HandlerDeps> = {}) {
  const repository = memoryRepository();
  let counter = 0;
  const notified: Array<{ review: NewReview; productName: string }> = [];
  const handler = createHandler({
    lookup: lookupProduct,
    shipping: SHIPPING,
    repository,
    allowedOrigins: [ORIGIN],
    now: () => NOW,
    randomBytes: (n) => Uint8Array.from({ length: n }, () => counter++),
    notifyReview: (review, productName) => {
      notified.push({ review, productName });
      return Promise.resolve();
    },
    ...overrides,
  });
  // An order, as a customer places it.
  const res = await handler(
    new Request(`${ORIGIN}/api/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({
        items: [{ id: "wide-tie-black", quantity: 1 }],
        customer: { name: "منى أحمد", phone: "01012345678", governorate: "القاهرة", address: "مدينة نصر، شارع عباس العقاد، عمارة 21" },
        shippingMethod: "standard",
        paymentMethod: "cod",
      }),
    }),
  );
  const { order } = (await res.json()) as { order: { id: string } };
  const deliver = async () => {
    for (const [from, to] of [["new", "confirmed"], ["confirmed", "shipped"], ["shipped", "delivered"]] as const) {
      const o = await repository.getOrder(order.id);
      assert.equal(await repository.setStatus(order.id, from, to, o!.version, NOW.toISOString(), `c-${to}`), "ok");
    }
  };
  return { handler, repository, orderId: order.id, deliver, notified };
}

const review = (orderId: string, extra: Record<string, unknown> = {}) =>
  new Request(`${ORIGIN}/api/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN },
    body: JSON.stringify({ orderId, phone: "01012345678", productId: "wide-tie-black", rating: 5, body: "حزام جميل جدًا والجلد ناعم", name: "منى", ...extra }),
  });

describe("reviews: who can review", () => {
  it("refuses until the order is delivered, with the same answer as a wrong phone (no probing)", async () => {
    const { handler, orderId, deliver } = await setup();
    const early = await handler(review(orderId));
    assert.equal(early.status, 422);
    assert.deepEqual(await early.json(), { error: "order_not_found" });
    await deliver();
    const wrongPhone = await handler(review(orderId, { phone: "01198765432" }));
    assert.deepEqual(await wrongPhone.json(), { error: "order_not_found" });
    const unknown = await handler(review("V-0000-NOPE1"));
    assert.deepEqual(await unknown.json(), { error: "order_not_found" });
  });

  it("takes a delivered order's belt once, keeps it pending, and tells the owner", async () => {
    const { handler, repository, orderId, deliver, notified } = await setup();
    await deliver();
    const notInOrder = await handler(review(orderId, { productId: "lace-white" }));
    assert.deepEqual(await notInOrder.json(), { error: "not_in_order" });
    const ok = await handler(review(orderId, { phone: "+20 101 234 5678" }));
    assert.equal(ok.status, 201, "the phone may be written in another common form");
    const again = await handler(review(orderId));
    assert.equal(again.status, 409);
    const [stored] = await repository.listReviews({ limit: 10 });
    assert.equal(stored?.status, "pending");
    assert.equal(notified.length, 1);
    assert.match(notified[0]!.productName, /\S/);
  });

  it("checks the fields and the origin", async () => {
    const { handler, orderId, deliver } = await setup();
    await deliver();
    const bad = await handler(review(orderId, { rating: 6, body: "قصير", name: "" }));
    assert.equal(bad.status, 422);
    const { errors } = (await bad.json()) as { errors: Record<string, string> };
    assert.deepEqual(Object.keys(errors).sort(), ["body", "name", "rating"]);
    const other = await handler(new Request(`${ORIGIN}/api/reviews`, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://evil.example" }, body: "{}" }));
    assert.equal(other.status, 403);
    assert.equal(parseReview({ orderId: "v-1", phone: "x" }).ok, false);
  });
});

describe("reviews: what the site shows", () => {
  it("only approved reviews, with their count and average", async () => {
    const { handler, repository, orderId, deliver } = await setup();
    await deliver();
    await handler(review(orderId));
    const get = () => handler(new Request(`${ORIGIN}/api/reviews?product=wide-tie-black`));
    assert.deepEqual(await (await get()).json(), { count: 0, average: 0, reviews: [] }, "pending reviews are not shown");
    const [r] = await repository.listReviews({ status: "pending", limit: 1 });
    assert.equal(await repository.setReviewStatus(r!.id, "approved", NOW.toISOString()), true);
    const res = await get();
    assert.equal(res.headers.get("Cache-Control"), "public, max-age=300");
    assert.deepEqual(await res.json(), { count: 1, average: 5, reviews: [{ name: "منى", rating: 5, body: "حزام جميل جدًا والجلد ناعم", date: "2026-12-06" }] });
    assert.equal((await handler(new Request(`${ORIGIN}/api/reviews?product=../x`))).status, 400);
  });

  it("the owner's messages: a new review to decide on, and the review link when an order is delivered", async () => {
    const msg = formatReviewMessage({ id: "R-1", orderId: "V-1", productId: "wide-tie-black", rating: 4, body: "حلو", name: "منى" }, "رباط عريض أسود");
    assert.match(msg, /★★★★☆/);
    assert.match(msg, /مش التقييم السلبي/);
    const { repository, orderId, deliver } = await setup();
    await deliver();
    const order = (await repository.getOrder(orderId))!;
    const text = formatStatusMessage(order, "shipped", "delivered", NOW, `https://vicuna-eg.com/ar/review/?order=${orderId}`);
    assert.ok(text.includes(`https://vicuna-eg.com/ar/review/?order=${orderId}`));
    assert.ok(!formatStatusMessage(order, "new", "confirmed", NOW, "https://x").includes("https://x"), "only when delivered");
  });
});

describe("reviews in D1", () => {
  it("stores one review per order and belt, lists by status and product, and records the decision", async () => {
    const repo = d1Repository(sqliteD1());
    const r = { id: "R-0011223344556677", orderId: "V-1206-AAAA1", productId: "wide-tie-black", rating: 5, body: "حزام جميل جدًا والجلد ناعم", name: "منى" };
    assert.equal(await repo.addReview(r, NOW.toISOString()), "ok");
    assert.equal(await repo.addReview({ ...r, id: "R-8899aabbccddeeff" }, NOW.toISOString()), "exists");
    assert.equal((await repo.listReviews({ status: "approved", productId: "wide-tie-black", limit: 10 })).length, 0);
    assert.equal(await repo.setReviewStatus(r.id, "approved", NOW.toISOString()), true);
    const [stored] = await repo.listReviews({ status: "approved", productId: "wide-tie-black", limit: 10 });
    assert.equal(stored?.decidedAt, NOW.toISOString());
    assert.equal(await repo.setReviewStatus("R-ffffffffffffffff", "rejected", NOW.toISOString()), false);
    assert.equal(await repo.schemaReady(), true);
  });
});
