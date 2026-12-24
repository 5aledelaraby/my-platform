// The daily backup (ADR 0027): every table, in the private bucket only, encrypted with the owner's key, proved by reading
// it back, and restorable. All customers here are made up.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { BACKUP_TABLES, backupJson, backupKey, openBackup, restoreSql, saveBackup, sealBackup } from "../src/backup.ts";
import type { BucketLike } from "../src/scheduled.ts";
import { d1Repository } from "../src/index.ts";
import type { D1Like } from "../src/index.ts";
import worker, { DAILY_BACKUP_CRON } from "../src/worker.ts";
import { sqliteD1 } from "./sqlite-d1.ts";

const NOW = new Date("2026-12-25T01:00:00Z");
const KEY = "made-up-test-password-1234";
const FILE = "backups/vicuna-backup-2026-12-25.json";
const NAME = "سلمى تجربة";
const PHONE = "01000000001";
const ADDRESS = "شارع 'التجربة'؛ عمارة 5\nالدور ~n~ التاني\r\nشقة \\n 3 -- ; DROP TABLE orders;";

function memoryBucket() {
  const files = new Map<string, string>();
  const bucket: BucketLike = {
    put: async (k, v) => void files.set(k, v),
    get: async (k) => (files.has(k) ? { text: async () => files.get(k)! } : null),
    delete: async (k) => void files.delete(k),
  };
  return { bucket, files };
}

/** A shop with something in every table. */
async function shop() {
  const db = sqliteD1();
  const repo = d1Repository(db);
  const at = "2026-12-20T10:00:00Z";
  await repo.setStock("lace-white", 5, null, at);
  await repo.setUsdRate(5_000, at);
  await repo.createPromo({ code: "TEST50", amount: 5_000, minSubtotal: 0, maxUses: 3, expiresAt: null }, at);
  const order = (id: string, paymentMethod: "cod" | "paypal") => ({
    id, createdAt: at, status: "new" as const, customer: { name: NAME, phone: PHONE, governorate: "القاهرة", address: ADDRESS },
    items: [{ productId: "lace-white", name: "Lace", unitPrice: 30_000, quantity: 1, lineTotal: 30_000 }], shippingMethod: "standard" as const, paymentMethod,
    promoCode: "TEST50", totals: { itemCount: 1, subtotal: 30_000, discount: 5_000, net: 25_000, shipping: 8_000, total: 33_000 },
  });
  assert.equal(await repo.insert(order("V-1220-AAAAA", "cod")), "ok");
  assert.equal(await repo.insert(order("V-1220-BBBBB", "paypal")), "ok");
  await repo.addReview({ id: "R-0123456789abcdef", orderId: "V-1220-AAAAA", productId: "lace-white", rating: 5, body: "تجربة لطيفة جدا", name: "سلمى" }, at);
  await repo.createReviewInvite({ token: "a".repeat(24), label: "تجربة", productId: null }, at);
  return { db, repo };
}

const dump = (db: ReturnType<typeof sqliteD1>) =>
  Object.fromEntries(BACKUP_TABLES.map((t) => [t, db.sqlite.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all().map((r) => ({ ...r }))]));

describe("the backup's content", () => {
  it("holds every table the migrations create, so a new table cannot be forgotten", async () => {
    const { db } = await shop();
    const tables = db.sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => String(r["name"]));
    assert.deepEqual([...tables].sort(), [...BACKUP_TABLES].sort());
    const json = JSON.parse(await backupJson(db, NOW)) as { tables: Record<string, unknown[]> };
    for (const t of BACKUP_TABLES) assert.ok(json.tables[t]!.length > 0, t);
    assert.equal(backupKey(NOW), FILE);
  });
});

describe("a restore", () => {
  for (const secret of [KEY, undefined]) {
    it(`gives back exactly the same shop from the stored file, and it works (${secret ? "encrypted" : "not encrypted"})`, async () => {
      const { db } = await shop();
      const { bucket, files } = memoryBucket();
      assert.deepEqual(await saveBackup(db, bucket, secret, NOW), { encryption: secret ? "on" : "off", orders: 2 });

      const restored = sqliteD1();
      const statements = restoreSql(await openBackup(files.get(FILE)!, secret));
      assert.ok(statements.every((s) => !/[\r\n]/.test(s)), "one line each, to paste into the D1 console");
      restored.sqlite.exec(statements.join("\n"));
      assert.deepEqual(dump(restored), dump(db));

      // The restored shop goes on: same address to the letter, and a cancelled order gives its belt back.
      const repo = d1Repository(restored);
      const order = (await repo.getOrder("V-1220-AAAAA"))!;
      assert.equal(order.customer.address, ADDRESS);
      assert.equal(await repo.setStatus(order.id, "new", "cancelled", order.version, NOW.toISOString(), "c"), "ok");
      assert.equal((await repo.stock()).get("lace-white"), 4);
    });
  }

  it("refuses a file that is not a backup, and names that could carry SQL", () => {
    assert.throws(() => restoreSql(JSON.stringify({ kind: "other" })), /^Error: backup_unknown_file$/);
    const evil = { kind: "vicuna-db-backup", version: 1, createdAt: "", tables: { orders: [{ "id) VALUES (1); DROP TABLE orders; --": 1 }] } };
    assert.throws(() => restoreSql(JSON.stringify(evil)), /^Error: backup_bad_column$/);
  });

  it("the command proves the file on a throwaway database before it writes anything, and prints no customer data", async () => {
    const { db } = await shop();
    const dir = mkdtempSync(join(tmpdir(), "backup-"));
    const [input, output] = [join(dir, "in.json"), join(dir, "restore.sql")];
    writeFileSync(input, await sealBackup(await backupJson(db, NOW), KEY, NOW));
    const script = new URL("../scripts/restore-backup.ts", import.meta.url).pathname;
    const out = execFileSync(process.execPath, [script, input, output], { env: { ...process.env, BACKUP_KEY: KEY }, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    assert.match(out, /orders: 2\n/);
    assert.ok(!out.includes(NAME) && !out.includes(PHONE));
    const restored = sqliteD1();
    restored.sqlite.exec(readFileSync(output, "utf8"));
    assert.deepEqual(dump(restored), dump(db));

    const wrong = spawnSync(process.execPath, [script, input, join(dir, "no.sql")], { env: { ...process.env, BACKUP_KEY: "another-password-entirely" }, encoding: "utf8" });
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /Nothing was written: backup_key_wrong_or_file_damaged/);
    assert.throws(() => readFileSync(join(dir, "no.sql")));
  });
});

describe("encryption", () => {
  it("the stored file shows nothing about a customer, and two days never look alike", async () => {
    const { db } = await shop();
    const { bucket, files } = memoryBucket();
    await saveBackup(db, bucket, KEY, NOW);
    const file = files.get(FILE)!;
    for (const secret of [NAME, PHONE, "V-1220", KEY]) assert.ok(!file.includes(secret) && !Buffer.from(file).includes(secret));
    assert.notEqual(await sealBackup("{}", KEY, NOW), await sealBackup("{}", KEY, NOW));
  });

  it("does not open with another key, without one, or when one character was changed", async () => {
    const file = await sealBackup('{"kind":"vicuna-db-backup"}', KEY, NOW);
    assert.equal(await openBackup(file, KEY), '{"kind":"vicuna-db-backup"}');
    await assert.rejects(openBackup(file, `${KEY}x`), /backup_key_wrong_or_file_damaged/);
    await assert.rejects(openBackup(file, undefined), /backup_key_missing/);
    await assert.rejects(openBackup(file.replace("2026-12-25", "2026-12-26"), KEY), /backup_key_wrong_or_file_damaged/);
    await assert.rejects(openBackup("not json", KEY), /backup_not_json/);
  });
});

describe("the daily job", () => {
  const realFetch = globalThis.fetch;
  let sent: Array<{ url: string; body: unknown }> = [];
  before(() => {
    globalThis.fetch = ((url: unknown, init?: { body?: unknown }) => {
      sent.push({ url: String(url), body: init?.body });
      return Promise.resolve(new Response("{}"));
    }) as unknown as typeof fetch;
  });
  after(() => {
    globalThis.fetch = realFetch;
  });
  beforeEach(() => {
    sent = [];
  });
  const run = (db: D1Like, more: Record<string, unknown>) =>
    worker.scheduled({ cron: DAILY_BACKUP_CRON, scheduledTime: NOW.getTime() }, { DB: db, TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1", ...more } as Parameters<typeof worker.scheduled>[1]);
  const text = () => (JSON.parse(String(sent[0]!.body)) as { text: string }).text;

  it("stores the file in the bucket and sends the chat one line, never a file and never customer data", async () => {
    const { db } = await shop();
    const { bucket, files } = memoryBucket();
    await run(db, { BACKUPS: bucket, BACKUP_KEY: KEY });
    assert.deepEqual([...files.keys()], [FILE]);
    assert.equal(sent.length, 1);
    assert.match(sent[0]!.url, /\/sendMessage$/);
    assert.match(text(), /^💾[\s\S]*عدد الطلبات فيها: 2[\s\S]*متشفّر/);
    for (const personal of [NAME, PHONE, "شارع", "V-1220"]) assert.ok(!String(sent[0]!.body).includes(personal), personal);
  });

  it("still saves the file without a key or with a short one, and says so", async () => {
    const { db } = await shop();
    const { bucket, files } = memoryBucket();
    await run(db, { BACKUPS: bucket, BACKUP_KEY: "short" });
    assert.match(text(), /⚠️ الملف مش متشفّر/);
    assert.match(files.get(FILE)!, /"kind":"vicuna-db-backup"/);
    sent = [];
    await run(db, { BACKUPS: bucket });
    assert.doesNotMatch(text(), /متشفّر/);
  });

  it("tells the owner the same day when the file was not saved, or cannot be read back", async () => {
    const { db } = await shop();
    const lost: BucketLike = { put: () => Promise.resolve(), get: () => Promise.resolve(null), delete: () => Promise.resolve() };
    await run(db, { BACKUPS: lost });
    assert.match(text(), /^⚠️[\s\S]*backup_not_stored/);
    sent = [];
    const cut: BucketLike = { ...lost, get: () => Promise.resolve({ text: async () => (await backupJson(db, new Date(0))) }) };
    await run(db, { BACKUPS: cut });
    assert.match(text(), /backup_differs/);
    sent = [];
    await run(db, {});
    assert.match(text(), /backup_bucket_not_configured/);
    sent = [];
    const leaky: BucketLike = { ...lost, put: () => Promise.reject(new Error(`failed near ${PHONE}`)) };
    await run(db, { BACKUPS: leaky });
    assert.ok(!text().includes(PHONE));
  });

  it("stores the file even without Telegram", async () => {
    const { db } = await shop();
    const { bucket, files } = memoryBucket();
    await run(db, { BACKUPS: bucket, TELEGRAM_BOT_TOKEN: undefined });
    assert.ok(files.has(FILE));
    assert.equal(sent.length, 0);
  });
});
