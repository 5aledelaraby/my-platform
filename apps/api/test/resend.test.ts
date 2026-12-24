// The same order sent twice (the first answer never reached the phone) is one order: on the real SQL as well as in memory.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import { SHIPPING, egp, lookupProduct } from "@platform/commerce";
import { createHandler, d1Repository, memoryRepository } from "../src/index.ts";
import type { HandlerDeps, OrderRepository } from "../src/index.ts";
import { orderSeed } from "../src/resend.ts";
import { sqliteD1 } from "./sqlite-d1.ts";

const ORIGIN = "https://vicuna-eg.com";
const REQUEST = "9f2c4e0b7a1d4c8e9b3f5a6d7c8e9f01";
const order = (extra: Record<string, unknown> = {}) => ({
  items: [{ id: "wide-tie-mustard", quantity: 2 }, { id: "lace-white", quantity: 1 }],
  customer: { name: "منى أحمد", phone: "01012345678", governorate: "القاهرة", address: "مدينة نصر، شارع عباس العقاد، عمارة 21", notes: "بعد العصر" },
  shippingMethod: "standard",
  paymentMethod: "cod",
  requestId: REQUEST,
  ...extra,
});

function shop(repository: OrderRepository, extra: Partial<HandlerDeps> = {}) {
  const clock = { now: new Date("2026-12-25T10:00:00Z") };
  const told: string[] = [];
  const handler = createHandler({
    lookup: lookupProduct,
    shipping: SHIPPING,
    repository,
    allowedOrigins: [ORIGIN],
    now: () => clock.now,
    randomBytes: (n) => new Uint8Array(randomBytes(n)),
    notify: (o) => Promise.resolve(void told.push(o.id)),
    ...extra,
  });
  const send = async (body: unknown) => {
    const res = await handler(new Request(`${ORIGIN}/api/orders`, { method: "POST", headers: { "Content-Type": "application/json", Origin: ORIGIN }, body: JSON.stringify(body) }));
    const data = (await res.json()) as { order?: { id: string; totals: { total: number } }; error?: string };
    return { status: res.status, id: data.order?.id, total: data.order?.totals.total, error: data.error };
  };
  return { send, clock, told };
}

for (const [name, make] of [
  ["in memory", () => memoryRepository({ "wide-tie-mustard": 5 }) as OrderRepository],
  ["on the database", () => d1Repository(sqliteD1())],
] as const) {
  describe(`an order sent again, ${name}`, () => {
    const start = async () => {
      const repository = make();
      const at = "2026-12-25T09:00:00Z";
      const had = (await repository.stock()).get("wide-tie-mustard") ?? null;
      if (had !== 5) await repository.setStock("wide-tie-mustard", 5, had, at);
      await repository.createPromo({ code: "ONCE", amount: egp(50), minSubtotal: 0, maxUses: 1, expiresAt: null }, at);
      return { repository, ...shop(repository) };
    };

    it("is stored, taken from stock and announced once, and gets the first order back", async () => {
      const { repository, send, told } = await start();
      const first = await send(order());
      const again = await send(order());
      assert.equal(first.status, 201);
      assert.deepEqual(again, first);
      assert.equal((await repository.listOrders({ limit: 10 })).length, 1);
      assert.equal((await repository.stock()).get("wide-tie-mustard"), 3);
      assert.deepEqual(told, [first.id]);
    });

    it("also when its code could be used once, and it used it", async () => {
      const { send } = await start();
      const first = await send(order({ promoCode: "ONCE" }));
      assert.equal(first.status, 201);
      assert.deepEqual(await send(order({ promoCode: "ONCE" })), first);
      assert.equal((await send(order({ promoCode: "ONCE", requestId: "another-request-0001" }))).status, 422);
    });

    it("also when the first took the last belts", async () => {
      const { send } = await start();
      const all = order({ items: [{ id: "wide-tie-mustard", quantity: 5 }] });
      const first = await send(all);
      assert.equal(first.status, 201);
      assert.deepEqual(await send(all), first);
      assert.equal((await send({ ...all, requestId: "another-request-0002" })).status, 409);
    });

    it("also just after midnight", async () => {
      const { send, clock, repository } = await start();
      clock.now = new Date("2026-12-31T23:59:58Z");
      const first = await send(order());
      clock.now = new Date("2027-01-01T00:00:06Z");
      assert.deepEqual(await send(order()), first);
      assert.equal((await repository.listOrders({ limit: 10 })).length, 1);
    });

    it("is a new order when anything in it changed, when the owner cancelled the first, or without a number", async () => {
      const { send: sendAny, repository } = await start();
      const send = (body: object) => sendAny({ ...body, items: [{ id: "lace-white", quantity: 1 }] });
      const first = await send(order());
      const other = await send(order({ customer: { ...order().customer, phone: "01112345678" } }));
      assert.equal(other.status, 201);
      assert.notEqual(other.id, first.id);
      assert.equal(await repository.setStatus(first.id!, "new", "cancelled", 0, "2026-12-25T11:00:00Z", "c1"), "ok");
      const after = await send(order());
      assert.equal(after.status, 201);
      assert.notEqual(after.id, first.id);
      const plain = [await send(order({ requestId: undefined })), await send(order({ requestId: undefined }))];
      assert.notEqual(plain[0]!.id, plain[1]!.id);
      assert.equal((await repository.listOrders({ limit: 10 })).length, 5);
    });
  });
}

describe("two sends that arrive together", () => {
  it("store one order", async () => {
    const stored = d1Repository(sqliteD1());
    // Each send looks twice (today and yesterday) before it stores: both sends look before either is stored.
    let looks = 0;
    const repository: OrderRepository = { ...stored, getOrder: (id) => (++looks <= 4 ? Promise.resolve(null) : stored.getOrder(id)) };
    const { send, told } = shop(repository);
    const [a, b] = await Promise.all([send(order()), send(order())]);
    assert.equal(a.status, 201);
    assert.deepEqual(a, b);
    assert.equal((await repository.listOrders({ limit: 10 })).length, 1);
    assert.equal(told.length, 1);
    assert.ok(looks > 4);
  });
});

describe("orderSeed", () => {
  it("takes only a plausible number", async () => {
    assert.equal((await orderSeed(REQUEST))?.length, 32);
    for (const bad of [undefined, null, 5, "", "short", "x".repeat(65), "<script>alert(1)</script>", { a: 1 }]) assert.equal(await orderSeed(bad), null);
  });
});
