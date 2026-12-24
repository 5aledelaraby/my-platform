// Scheduled jobs: the hourly watch reports only failures; the cron strings match wrangler.toml. The daily backup has its
// own tests (backup.test.ts).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { ALERT_EVERY_MS, RECOVERED_MESSAGE, WATCH_STATE_KEY, alertMessage, failedChecks, watch } from "../src/scheduled.ts";
import type { BucketLike } from "../src/scheduled.ts";
import worker, { DAILY_BACKUP_CRON, HOURLY_WATCH_CRON } from "../src/worker.ts";
import type { D1Like } from "../src/repository.ts";

const fakeDb = (rows: Record<string, unknown[]>): D1Like =>
  ({
    prepare: (sql: string) => {
      const table = /FROM (\w+)/.exec(sql)![1]!;
      const st = { bind: () => st, all: async () => ({ results: rows[table] ?? [], success: true }), first: async () => null, run: async () => ({ results: [], success: true }) };
      return st;
    },
    batch: async () => [],
  }) as unknown as D1Like;

describe("hourly watch", () => {
  const checks = [{ name: "a", url: "https://x/a" }, { name: "b", url: "https://x/b" }, { name: "c", url: "https://x/c" }];
  it("lists only failures: an error status or no answer", async () => {
    const f = ((url: string) => (url.endsWith("/a") ? Promise.resolve(new Response("ok")) : url.endsWith("/b") ? Promise.resolve(new Response("x", { status: 503 })) : Promise.reject(new Error("down")))) as unknown as typeof fetch;
    assert.deepEqual(await failedChecks(checks, f), ["b (503)", "c (لا يرد)"]);
    const all = (() => Promise.resolve(new Response("ok"))) as unknown as typeof fetch;
    assert.deepEqual(await failedChecks(checks, all), []);
    assert.match(alertMessage(["b (503)"]), /الموقع فيه مشكلة[\s\S]*- b \(503\)/);
  });
});

const memoryBucket = () => {
  const files = new Map<string, string>();
  const bucket: BucketLike = {
    put: async (k, v) => void files.set(k, v),
    get: async (k) => (files.has(k) ? { text: async () => files.get(k)! } : null),
    delete: async (k) => void files.delete(k),
  };
  return { bucket, files };
};

describe("site watch messages", () => {
  it("alerts once, then at most every 24 hours, and says when the site is back", async () => {
    const { bucket, files } = memoryBucket();
    const sent: string[] = [];
    const send = async (t: string) => void sent.push(t);
    const t0 = new Date("2026-10-18T10:00:00Z");
    const at = (ms: number) => new Date(t0.getTime() + ms);
    assert.equal(await watch([], bucket, send, t0), "quiet");
    assert.equal(await watch(["a (503)"], bucket, send, t0), "alert");
    assert.ok(files.has(WATCH_STATE_KEY));
    assert.equal(await watch(["a (503)"], bucket, send, at(3600_000)), "quiet");
    assert.equal(await watch(["a (503)"], bucket, send, at(ALERT_EVERY_MS - 1)), "quiet");
    assert.equal(await watch(["a (503)"], bucket, send, at(ALERT_EVERY_MS)), "alert");
    assert.equal(await watch([], bucket, send, at(ALERT_EVERY_MS + 3600_000)), "recovered");
    assert.equal(await watch([], bucket, send, at(ALERT_EVERY_MS + 7200_000)), "quiet");
    assert.equal(sent.length, 3);
    assert.equal(sent[2], RECOVERED_MESSAGE);
    assert.ok(!files.has(WATCH_STATE_KEY));
  });
});

describe("cron triggers", () => {
  it("match wrangler.toml", () => {
    const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
    assert.match(toml, new RegExp(`crons = \\["${DAILY_BACKUP_CRON.replace(/\*/g, "\\*")}", "${HOURLY_WATCH_CRON.replace(/\*/g, "\\*")}"\\]`));
  });

  it("do nothing without Telegram settings", async () => {
    await worker.scheduled({ cron: DAILY_BACKUP_CRON, scheduledTime: Date.now() }, { DB: fakeDb({}) });
  });
});
