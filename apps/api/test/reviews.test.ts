// Verified reviews (ADR 0024): only a delivered order's customer (order number + phone) reviews a belt from it, once;
// nothing shows until the owner approves; the site gets approved reviews only, with their count and average.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHIPPING, lookupProduct } from "@platform/commerce";
import { ADMIN_HEADER, createAdminHandler, createHandler, d1Repository, formatReviewMessage, formatStatusMessage, memoryRepository, parseReview } from "../src/index.ts";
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

describe("reviews: one-time links for customers who bought before the site", () => {
  const TOKEN = "0123456789abcdef01234567";
  const byLink = (extra: Record<string, unknown> = {}) =>
    new Request(`${ORIGIN}/api/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({ invite: TOKEN, productId: "wide-tie-black", rating: 5, body: "اشتريته من سنة ولسه زي ما هو", name: "هبة", ...extra }),
    });
  const notifiedWith: string[] = [];
  async function withLink(productId: string | null) {
    const repository = memoryRepository();
    await repository.createReviewInvite({ token: TOKEN, label: "هبة من فيسبوك", productId }, NOW.toISOString());
    const handler = createHandler({
      lookup: lookupProduct, shipping: SHIPPING, repository, allowedOrigins: [ORIGIN], now: () => NOW,
      randomBytes: (n) => new Uint8Array(n).fill(7),
      notifyReview: (_review, _name, via) => { notifiedWith.push(via ?? ""); return Promise.resolve(); },
    });
    return { handler, repository };
  }

  it("takes one review from a link, with no order number or phone, keeps it pending and tells the owner where it came from", async () => {
    const { handler, repository } = await withLink(null);
    assert.equal((await handler(byLink())).status, 201);
    const [stored] = await repository.listReviews({ limit: 5 });
    assert.equal(stored?.status, "pending");
    assert.equal(stored?.orderId, `I-${TOKEN}`);
    assert.equal((await repository.getReviewInvite(TOKEN))?.reviewId, stored?.id);
    assert.deepEqual(notifiedWith.at(-1), "لينك تقييم: هبة من فيسبوك");
    const again = await handler(byLink({ productId: "ruffle-red" }));
    assert.deepEqual(await again.json(), { error: "invite_not_found" }, "a link is used once");
  });

  it("refuses an unknown link, another belt than the link's, and a malformed link", async () => {
    const { handler } = await withLink("wide-tie-black");
    assert.deepEqual(await (await handler(byLink({ productId: "ruffle-red" }))).json(), { error: "not_in_invite" });
    assert.deepEqual(await (await handler(byLink({ invite: "ffffffffffffffffffffffff" }))).json(), { error: "invite_not_found" });
    const bad = await handler(byLink({ invite: "x" }));
    assert.equal(bad.status, 422);
    assert.deepEqual(Object.keys(((await bad.json()) as { errors: Record<string, string> }).errors), ["invite"]);
    assert.equal((await handler(byLink())).status, 201);
  });

  it("the owner makes links in the admin, for one belt or any, and sees which were used", async () => {
    const repository = d1Repository(sqliteD1());
    let i = 0;
    const admin = createAdminHandler({
      repository, verify: () => Promise.resolve("owner@example.com"), now: () => NOW,
      randomBytes: (n) => Uint8Array.from({ length: n }, () => i++ % 256), siteOrigin: "https://vicuna-eg.com",
    });
    const handler = createHandler({ lookup: lookupProduct, shipping: SHIPPING, repository, allowedOrigins: [], now: () => NOW, randomBytes: (n) => new Uint8Array(n), admin, adminHost: "admin.vicuna-eg.com" });
    const post = (body: unknown) =>
      handler(new Request("https://admin.vicuna-eg.com/api/review-invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", [ADMIN_HEADER]: "1", Origin: "https://admin.vicuna-eg.com" },
        body: JSON.stringify(body),
      }));
    const made = await post({ label: "  منى   من الواتساب ", productId: "wide-tie-black" });
    assert.equal(made.status, 201);
    const { invite, url } = (await made.json()) as { invite: { token: string; label: string }; url: string };
    assert.match(invite.token, /^[a-f0-9]{24}$/);
    assert.equal(invite.label, "منى من الواتساب");
    assert.equal(url, `https://vicuna-eg.com/ar/review/?invite=${invite.token}&product=wide-tie-black`);
    assert.equal((await post({ label: "سارة" })).status, 201, "any belt");
    assert.equal((await post({ label: "" })).status, 400);
    assert.equal((await post({ label: "x".repeat(61) })).status, 400);
    assert.equal((await post({ label: "ندى", productId: "no-such-belt" })).status, 400);
    const list = (await (await handler(new Request("https://admin.vicuna-eg.com/api/review-invites"))).json()) as { invites: Array<{ label: string; usedAt: string | null }>; products: unknown[] };
    assert.deepEqual(list.invites.map((x) => x.label).sort(), ["سارة", "منى من الواتساب"]);
    assert.ok(list.products.length > 10);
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

  it("a one-time link adds its review and is marked used in one step, once", async () => {
    const repo = d1Repository(sqliteD1());
    const token = "abcdefabcdefabcdefabcdef";
    await repo.createReviewInvite({ token, label: "منى", productId: null }, NOW.toISOString());
    const r = { id: "R-1111111111111111", orderId: `I-${token}`, productId: "ruffle-red", rating: 4, body: "حلو ومريح على الفستان", name: "منى" };
    assert.equal(await repo.addInvitedReview(token, r, NOW.toISOString()), "ok");
    assert.equal(await repo.addInvitedReview(token, { ...r, id: "R-2222222222222222" }, NOW.toISOString()), "used");
    assert.equal(await repo.addInvitedReview("000000000000000000000000", { ...r, id: "R-3333333333333333" }, NOW.toISOString()), "used");
    assert.equal((await repo.listReviews({ limit: 10 })).length, 1);
    const [invite] = await repo.listReviewInvites(10);
    assert.equal(invite?.usedAt, NOW.toISOString());
    assert.equal(invite?.reviewId, r.id);
  });
});
