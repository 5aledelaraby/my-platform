// A PayPal payment after the customer paid (ADR 0026): held by PayPal, then taken, declined, refunded or never finished.
// Runs the real Worker (its routes, its hourly job, a real SQLite database with every migration) against a stand-in for
// PayPal's API (fake-paypal.ts). No test reaches PayPal.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { UNPAID_AFTER_MS, d1Repository, memoryRepository, readWebhookEvent } from "../src/index.ts";
import type { PaypalStatus } from "../src/index.ts";
import worker, { HOURLY_WATCH_CRON } from "../src/worker.ts";
import { fakePaypalServer } from "./fake-paypal.ts";
import { sqliteD1 } from "./sqlite-d1.ts";

const SITE = "https://vicuna-eg.com";
const WEBHOOK = `${SITE}/api/paypal/webhook`;
const WEBHOOK_ID = "8PT597110X687430LKGECATA";
const BELT = "lace-white";

type Env = Parameters<typeof worker.fetch>[1];
let paypal: ReturnType<typeof fakePaypalServer>;
let db: ReturnType<typeof sqliteD1>;
let env: Env;
const realFetch = globalThis.fetch;

before(() => {
  globalThis.fetch = ((...args: Parameters<typeof fetch>) => paypal.fetchImpl(...args)) as typeof fetch;
});
after(() => {
  globalThis.fetch = realFetch;
});
beforeEach(async () => {
  paypal = fakePaypalServer();
  db = sqliteD1();
  const files = new Map<string, string>();
  env = {
    DB: db,
    ALLOWED_ORIGINS: SITE,
    TELEGRAM_BOT_TOKEN: "bot",
    TELEGRAM_CHAT_ID: "1",
    PAYPAL_CLIENT_ID: "client",
    PAYPAL_CLIENT_SECRET: "x",
    PAYPAL_WEBHOOK_ID: WEBHOOK_ID,
    BACKUPS: {
      put: async (k, v) => void files.set(k, v),
      get: async (k) => (files.has(k) ? { text: async () => files.get(k)! } : null),
      delete: async (k) => void files.delete(k),
    },
  };
  const repo = d1Repository(db);
  await repo.setUsdRate(5_000, "2026-12-01T00:00:00Z");
  await repo.setStock(BELT, 10, null, "2026-12-01T00:00:00Z");
});

const repo = () => d1Repository(db);
const post = async (path: string, body: unknown) => {
  const res = await worker.fetch(new Request(`${SITE}/api${path}`, { method: "POST", headers: { "Content-Type": "application/json", Origin: SITE }, body: JSON.stringify(body) }), env);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const stock = async () => (await repo().stock()).get(BELT);
const payment = async (id: string) => (await repo().getOrder(id))!.paypal!;
const cancel = async (id: string) => {
  const o = (await repo().getOrder(id))!;
  assert.equal(await repo().setStatus(id, o.status, "cancelled", o.version, new Date().toISOString(), "change"), "ok");
};
const hourly = (at = new Date()) => worker.scheduled({ cron: HOURLY_WATCH_CRON, scheduledTime: at.getTime() }, env);
const send = async (request: Request) => (await worker.fetch(request, env)).status;
const message = (type: string, id: string) => paypal.message(`PAYMENT.CAPTURE.${type}`, id, WEBHOOK_ID, WEBHOOK);

async function placeOrder(): Promise<string> {
  const { status, body } = await post("/orders", {
    items: [{ id: BELT, quantity: 2 }],
    customer: { name: "منى أحمد", phone: "01012345678", governorate: "القاهرة", address: "مدينة نصر، شارع عباس العقاد" },
    paymentMethod: "paypal",
  });
  assert.equal(status, 201);
  return (body["order"] as { id: string }).id;
}
async function openPaypal(id: string): Promise<string> {
  const { status, body } = await post("/paypal/orders", { orderId: id });
  assert.equal(status, 201, JSON.stringify(body));
  return body["id"] as string;
}
/** An order whose payment PayPal holds: what used to stay unpaid forever. */
async function heldOrder(): Promise<string> {
  const id = await placeOrder();
  const ppId = await openPaypal(id);
  paypal.approve(ppId);
  paypal.onCapture("PENDING");
  assert.deepEqual(await post("/paypal/capture", { orderId: id, paypalOrderId: ppId }), { status: 202, body: { paid: false, pending: true } });
  paypal.telegram.length = 0;
  paypal.calls.length = 0;
  return id;
}

describe("a payment PayPal holds", () => {
  it("is kept as PENDING with its payment id, is not paid, and the owner is told once", async () => {
    const id = await placeOrder();
    const ppId = await openPaypal(id);
    paypal.approve(ppId);
    paypal.onCapture("PENDING");
    paypal.telegram.length = 0;
    await post("/paypal/capture", { orderId: id, paypalOrderId: ppId });
    await post("/paypal/capture", { orderId: id, paypalOrderId: ppId });
    assert.deepEqual(await payment(id), { orderId: ppId, usdCents: (await payment(id)).usdCents, status: "PENDING", captureId: `PAY${ppId}`, paidAt: null });
    assert.equal(paypal.telegram.length, 1);
    assert.match(paypal.telegram[0]!, /^⏳/);
    assert.equal((await repo().listOrders({ limit: 1 }))[0]?.paid, false);
  });

  it("never opens a second payment while the first is held", async () => {
    const id = await heldOrder();
    assert.deepEqual(await post("/paypal/orders", { orderId: id }), { status: 202, body: { paid: false, pending: true } });
    assert.equal(paypal.orders.size, 1);
    assert.equal(await repo().setPaypalOrder(id, "ORDER999999", 100), false, "the database refuses it too");
  });

  for (const way of ["webhook", "hourly check"] as const) {
    const tell = async (type: string, id: string) => (way === "webhook" ? assert.equal(await send(message(type, id)), 200) : hourly());

    it(`is marked paid when PayPal takes it (${way}); repeats change nothing`, async () => {
      const id = await heldOrder();
      const before = await stock();
      paypal.settle(id, "COMPLETED");
      await tell("COMPLETED", id);
      const paid = await payment(id);
      assert.equal(paid.status, "COMPLETED");
      assert.ok(paid.paidAt);
      assert.equal(paypal.telegram.length, 1);
      assert.match(paypal.telegram[0]!, new RegExp(`^✅ اتدفع بـ PayPal: الطلب ${id}`));

      assert.equal(await send(message("COMPLETED", id)), 200);
      await hourly();
      await hourly();
      assert.deepEqual(await payment(id), paid);
      assert.equal(paypal.telegram.length, 1, "told once, whatever comes again");
      assert.equal(await stock(), before, "stock was taken with the order, not again with the payment");
      assert.equal((await repo().getOrder(id))?.status, "new", "the order's status stays the owner's");
    });

    it(`is marked declined when PayPal refuses it (${way}), keeps its belts, and she can pay again`, async () => {
      const id = await heldOrder();
      paypal.settle(id, "DECLINED");
      await tell("DECLINED", id);
      assert.deepEqual([(await payment(id)).status, (await payment(id)).paidAt], ["DECLINED", null]);
      assert.equal(paypal.telegram.length, 1);
      assert.match(paypal.telegram[0]!, /^❌[\s\S]*لسه محجوزة/);
      assert.equal(await stock(), 8);
      await hourly();
      assert.equal(paypal.telegram.length, 1);

      const again = await openPaypal(id);
      paypal.approve(again);
      paypal.onCapture("COMPLETED");
      assert.equal((await post("/paypal/capture", { orderId: id, paypalOrderId: again })).status, 200);
      assert.deepEqual([(await payment(id)).status, (await payment(id)).captureId], ["COMPLETED", `PAY${again}`]);
      // The old payment's message arrives after the new payment.
      const late = JSON.stringify({ event_type: "PAYMENT.CAPTURE.DECLINED", resource: { id: "PAYORDER000001", custom_id: id, supplementary_data: { related_ids: { order_id: "ORDER000001" } } } });
      assert.equal(await send(paypal.signedRequest(late, WEBHOOK_ID, WEBHOOK)), 200);
      assert.equal((await payment(id)).status, "COMPLETED");
    });

    it(`tells the owner when the money arrives after he cancelled the order (${way}); stock is not taken again`, async () => {
      const id = await heldOrder();
      await cancel(id);
      assert.equal(await stock(), 10);
      paypal.settle(id, "COMPLETED");
      await tell("COMPLETED", id);
      assert.ok((await payment(id)).paidAt);
      assert.equal((await repo().getOrder(id))?.status, "cancelled");
      assert.equal(await stock(), 10);
      assert.match(paypal.telegram.at(-1)!, /ملغي[\s\S]*رجّع الفلوس من حساب PayPal/);
    });
  }

  it("works by the hourly check alone, without a webhook id", async () => {
    delete env.PAYPAL_WEBHOOK_ID;
    const id = await heldOrder();
    assert.equal(await send(message("COMPLETED", id)), 503);
    paypal.settle(id, "COMPLETED");
    await hourly();
    assert.equal((await payment(id)).status, "COMPLETED");
  });
});

describe("messages late or out of order", () => {
  it("PENDING after COMPLETED, and COMPLETED after REFUNDED, change nothing", async () => {
    const id = await heldOrder();
    const [pending, completed, refunded] = [message("PENDING", id), message("COMPLETED", id), message("REFUNDED", id)];
    paypal.settle(id, "COMPLETED");
    assert.equal(await send(completed), 200);
    assert.equal(await send(pending), 200);
    assert.equal((await payment(id)).status, "COMPLETED");
    paypal.settle(id, "REFUNDED");
    assert.equal(await send(refunded), 200);
    assert.equal(await send(message("COMPLETED", id)), 200);
    assert.equal((await payment(id)).status, "REFUNDED");
    assert.deepEqual(paypal.telegram.map((t) => t.slice(0, 2).trim()), ["✅", "↩️"]);
  });

  it("a refund that arrives before the payment's own message still ends as refunded, and never as paid", async () => {
    const id = await heldOrder();
    paypal.settle(id, "REFUNDED");
    assert.equal(await send(message("REFUNDED", id)), 200);
    const p = await payment(id);
    assert.equal(p.status, "REFUNDED");
    assert.ok(p.paidAt, "the money was taken once");
    assert.equal((await repo().listOrders({ limit: 1 }))[0]?.paid, false);
    assert.equal((await post("/paypal/orders", { orderId: id })).body["error"], "already_paid", "no new payment on a refunded order");
  });

  it("a partial refund, then the rest", async () => {
    const id = await heldOrder();
    paypal.settle(id, "PARTIALLY_REFUNDED");
    assert.equal(await send(message("REFUNDED", id)), 200);
    assert.equal((await payment(id)).status, "PARTIALLY_REFUNDED");
    assert.equal((await repo().listOrders({ limit: 1 }))[0]?.paid, true);
    paypal.settle(id, "REFUNDED");
    assert.equal(await send(message("REFUNDED", id)), 200);
    assert.equal((await payment(id)).status, "REFUNDED");
  });

  it("a reversal (dispute) is kept and told once", async () => {
    const id = await heldOrder();
    paypal.settle(id, "COMPLETED");
    await hourly();
    assert.equal(await send(message("REVERSED", id)), 200);
    assert.equal(await send(message("REVERSED", id)), 200);
    assert.equal((await payment(id)).status, "REVERSED");
    assert.equal(paypal.telegram.filter((t) => t.startsWith("⚠️")).length, 1);
  });

  it("asks PayPal to send the message again while PayPal's own records are behind it, or PayPal is down", async () => {
    const id = await heldOrder();
    assert.equal(await send(message("COMPLETED", id)), 503);
    assert.equal((await payment(id)).status, "PENDING");
    paypal.setDown(true);
    assert.equal(await send(message("COMPLETED", id)), 503);
    paypal.setDown(false);
    paypal.settle(id, "COMPLETED");
    assert.equal(await send(message("COMPLETED", id)), 200);
    assert.equal((await payment(id)).status, "COMPLETED");
  });

  it("the webhook and the hourly check at the same moment tell the owner once", async () => {
    const id = await heldOrder();
    paypal.settle(id, "COMPLETED");
    await Promise.all([send(message("COMPLETED", id)), send(message("COMPLETED", id)), hourly(), hourly()]);
    assert.equal(paypal.telegram.length, 1);
  });
});

describe("webhook security", () => {
  it("refuses a message PayPal did not sign: changed body, another webhook's signature, missing headers", async () => {
    const id = await heldOrder();
    paypal.settle(id, "COMPLETED");
    const changed = message("COMPLETED", id);
    const body = (await changed.text()).replace(/"value": "[\d.]+"/, '"value": "0.01"');
    assert.equal(await send(new Request(WEBHOOK, { method: "POST", headers: changed.headers, body })), 403);
    assert.equal(await send(paypal.message("PAYMENT.CAPTURE.COMPLETED", id, "ANOTHERWEBHOOK00", WEBHOOK)), 403);
    assert.equal(await send(new Request(WEBHOOK, { method: "POST", body: await message("COMPLETED", id).text() })), 400);
    assert.equal((await payment(id)).status, "PENDING", "nothing changed");
    assert.equal(paypal.telegram.length, 0);
  });

  it("answers 200 to messages it does not use and orders it does not know, without asking PayPal more than needed", async () => {
    const id = await heldOrder();
    assert.equal(await send(paypal.message("CHECKOUT.ORDER.APPROVED", id, WEBHOOK_ID, WEBHOOK)), 200);
    assert.equal(paypal.calls.length, 0);
    const other = JSON.stringify({ event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { id: "PAY12345678", custom_id: "V-0101-NOONE" } });
    assert.equal(await send(paypal.signedRequest(other, WEBHOOK_ID, WEBHOOK)), 200);
    assert.equal(paypal.telegram.length, 0);
  });

  it("refuses other methods, broken JSON and huge bodies", async () => {
    assert.equal(await send(new Request(WEBHOOK)), 405);
    assert.equal(await send(paypal.signedRequest("{", WEBHOOK_ID, WEBHOOK)), 400);
    assert.equal(await send(paypal.signedRequest(`{"a":"${"x".repeat(70_000)}"}`, WEBHOOK_ID, WEBHOOK)), 413);
  });

  it("money through a PayPal order that was replaced meanwhile is never marked paid by itself, and never silent", async () => {
    const id = await placeOrder();
    const first = await openPaypal(id);
    const second = await openPaypal(id);
    assert.notEqual(first, second);
    paypal.telegram.length = 0;
    const raw = JSON.stringify({ event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { id: "PAYFIRST0001", custom_id: id, supplementary_data: { related_ids: { order_id: first } } } });
    assert.equal(await send(paypal.signedRequest(raw, WEBHOOK_ID, WEBHOOK)), 200);
    assert.equal((await payment(id)).paidAt, null);
    assert.equal(paypal.telegram.length, 1);
    assert.match(paypal.telegram[0]!, /PAYFIRST0001/);
  });

  it("reads our order, PayPal's order and the payment from both kinds of message", () => {
    const read = (resource: unknown, type = "PAYMENT.CAPTURE.REFUNDED") => readWebhookEvent(JSON.stringify({ event_type: type, resource }));
    assert.deepEqual(read({ id: "1JU08902781691411", links: [{ rel: "up", href: "https://api.paypal.com/v2/payments/captures/2GG279541U471931P" }] }), {
      announces: "PARTIALLY_REFUNDED", orderId: null, paypalOrderId: null, captureId: "2GG279541U471931P",
    });
    assert.deepEqual(read({ id: "2GG279541U471931P", custom_id: "V-1", links: [{ rel: "up", href: "https://api.paypal.com/v2/checkout/orders/5O190127TN364715T" }] }, "PAYMENT.CAPTURE.PENDING"), {
      announces: "PENDING", orderId: "V-1", paypalOrderId: "5O190127TN364715T", captureId: "2GG279541U471931P",
    });
    assert.equal(read({}, "constructor")?.announces, null);
    assert.equal(readWebhookEvent("[]"), null);
  });
});

describe("payments that never finished", () => {
  const later = () => new Date(Date.now() + UNPAID_AFTER_MS + 60_000);

  it("the page lost PayPal's answer: the hourly check finds the payment and records it", async () => {
    const id = await placeOrder();
    const ppId = await openPaypal(id);
    paypal.orders.get(ppId)!.status = "COMPLETED";
    paypal.orders.get(ppId)!.payment = { id: "PAYLOST00001", status: "COMPLETED" };
    paypal.telegram.length = 0;
    await hourly();
    assert.deepEqual([(await payment(id)).status, (await payment(id)).captureId], ["COMPLETED", "PAYLOST00001"]);
    assert.match(paypal.telegram[0]!, /^✅/);
  });

  for (const [name, opened] of [["PayPal opened but not paid, and expired there", true], ["PayPal never opened", false]] as const) {
    it(`${name}: after three days the owner is told once, and the belts stay held until he decides`, async () => {
      const id = await placeOrder();
      const ppId = opened ? await openPaypal(id) : null;
      paypal.telegram.length = 0;
      await hourly();
      assert.equal((await payment(id)).status, null, "too early to say");
      if (ppId) paypal.orders.delete(ppId);
      await hourly(later());
      await hourly(later());
      assert.equal((await payment(id)).status, "ABANDONED");
      assert.equal(paypal.telegram.length, 1);
      assert.match(paypal.telegram[0]!, /^⌛[\s\S]*لسه محجوزة/);
      assert.equal(await stock(), 8);
      assert.equal((await repo().getOrder(id))?.status, "new");
      // She comes back and pays.
      const again = await openPaypal(id);
      assert.equal((await payment(id)).status, null);
      paypal.approve(again);
      paypal.onCapture("COMPLETED");
      assert.equal((await post("/paypal/capture", { orderId: id, paypalOrderId: again })).status, 200);
      assert.equal((await payment(id)).status, "COMPLETED");
    });
  }

  it("says nothing about an order the owner already cancelled, and takes no money by itself", async () => {
    const id = await placeOrder();
    paypal.approve(await openPaypal(id));
    await cancel(id);
    paypal.telegram.length = 0;
    await hourly(later());
    assert.equal((await payment(id)).status, "ABANDONED");
    assert.equal(paypal.telegram.length, 0);
    assert.ok(!paypal.calls.some((c) => c.endsWith("/capture")), "the check never captures");
  });

  it("checks at most 15 a run, the longest unchecked first, and signs in to PayPal once", async () => {
    for (let i = 0; i < 17; i++) await openPaypal(await placeOrder1());
    paypal.calls.length = 0;
    await hourly();
    assert.equal(paypal.calls.filter((c) => c.startsWith("GET /v2/")).length, 15);
    assert.equal(paypal.calls.filter((c) => c.endsWith("/token")).length, 1);
    const first = new Set(paypal.calls.filter((c) => c.startsWith("GET /v2/")));
    paypal.calls.length = 0;
    await hourly();
    const second = paypal.calls.filter((c) => c.startsWith("GET /v2/"));
    assert.equal(second.filter((c) => !first.has(c)).length, 2, "the two left over come first");
  });
  async function placeOrder1(): Promise<string> {
    await repo().setStock(BELT, 10, (await stock())!, new Date().toISOString());
    return placeOrder();
  }

  it("a check PayPal cannot answer stops nothing and reaches the owner's hourly alert", async () => {
    const id = await heldOrder();
    paypal.setDown(true);
    await hourly();
    assert.equal((await payment(id)).status, "PENDING");
    assert.match(paypal.telegram.at(-1)!, /مراجعة دفعات PayPal/);
    paypal.setDown(false);
    paypal.settle(id, "COMPLETED");
    await hourly();
    assert.equal((await payment(id)).status, "COMPLETED");
    assert.match(paypal.telegram.at(-1)!, /رجع يشتغل/);
  });

  it("staging's payments are checked in its own database with the sandbox, and marked as tests", async () => {
    const staging = sqliteD1();
    const order = await placeOrder();
    // The same order in staging's database, opened long ago and never paid.
    const row = db.sqlite.prepare("SELECT * FROM orders WHERE id = ?").get(order) as Record<string, string | number | null>;
    const cols = Object.keys(row);
    staging.sqlite.prepare(`INSERT INTO orders (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).run(...cols.map((c) => row[c]!));
    env = { ...env, DB_STAGING: staging, PAYPAL_SANDBOX_CLIENT_ID: "sb", PAYPAL_SANDBOX_CLIENT_SECRET: "x" };
    paypal.telegram.length = 0;
    await hourly(later());
    assert.equal((await d1Repository(staging).getOrder(order))?.paypal?.status, "ABANDONED");
    assert.ok(paypal.telegram.some((t) => t.startsWith("🧪")));
  });
});

describe("the payment's state in both repositories", () => {
  const ALL: PaypalStatus[] = ["ABANDONED", "PENDING", "DECLINED", "COMPLETED", "PARTIALLY_REFUNDED", "REFUNDED", "REVERSED"];
  it("moves only forward, the same way in memory and in D1", async () => {
    const run = async (make: () => ReturnType<typeof d1Repository>) => {
      const out: string[] = [];
      for (const from of [null, ...ALL]) {
        for (const to of ALL) {
          const r = make();
          await r.insert({
            id: "V-1", createdAt: "2026-12-25T00:00:00Z", status: "new", customer: { name: "Test", phone: "01000000000", governorate: "x", address: "x" },
            items: [{ productId: BELT, name: "x", unitPrice: 100, quantity: 1, lineTotal: 100 }], shippingMethod: "standard", paymentMethod: "paypal",
            totals: { itemCount: 1, subtotal: 100, discount: 0, net: 100, shipping: 0, total: 100 },
          });
          await r.setPaypalOrder("V-1", "PP000001", 2);
          if (from) assert.equal(await r.recordPayment("V-1", { paypalOrderId: "PP000001", status: from, captureId: "C1" }, "t1"), "recorded");
          const result = await r.recordPayment("V-1", { paypalOrderId: "PP000001", status: to, captureId: null }, "t2");
          const p = (await r.getOrder("V-1"))!.paypal!;
          out.push(`${from}>${to}: ${result} ${p.status} ${p.captureId} ${p.paidAt}`);
          assert.equal(await r.recordPayment("V-1", { paypalOrderId: "OTHER001", status: to, captureId: null }, "t3"), "not_found");
        }
      }
      return out;
    };
    const d1 = await run(() => d1Repository(sqliteD1()));
    assert.deepEqual(await run(() => memoryRepository()), d1);
    assert.ok(d1.includes("COMPLETED>PENDING: unchanged COMPLETED C1 t1"));
    assert.ok(d1.includes("COMPLETED>REFUNDED: recorded REFUNDED C1 t1"));
    assert.ok(d1.includes("PENDING>ABANDONED: unchanged PENDING C1 null"));
  });

  it("an order paid before this change reads as paid and can still be refunded", async () => {
    const id = await placeOrder();
    const ppId = await openPaypal(id);
    db.sqlite.prepare("UPDATE orders SET paid_at = 't0', paypal_capture_id = 'OLDPAY000001', paypal_status = NULL WHERE id = ?").run(id);
    assert.equal((await payment(id)).status, "COMPLETED");
    assert.equal(await repo().recordPayment(id, { paypalOrderId: ppId, status: "COMPLETED", captureId: "X" }, "t1"), "unchanged");
    assert.equal(await repo().recordPayment(id, { paypalOrderId: ppId, status: "REFUNDED", captureId: null }, "t1"), "recorded");
    assert.deepEqual([(await payment(id)).captureId, (await payment(id)).paidAt], ["OLDPAY000001", "t0"]);
  });
});
