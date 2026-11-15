// Visit and action notices relayed from the site Worker (ACTIVITY_RELAY_HOST): sent to the orders' Telegram chat.
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import worker, { ACTIVITY_RELAY_HOST } from "../src/worker.ts";
import type { D1Like } from "../src/index.ts";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const db = {} as D1Like;
const relay = (body: unknown, method = "POST") =>
  new Request(`https://${ACTIVITY_RELAY_HOST}/`, { method, headers: { "Content-Type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify(body) } : {}) });

describe("activity relay", () => {
  it("sends the text to the orders' bot and chat", async () => {
    const sent: { url: string; body: { chat_id: string; text: string } }[] = [];
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
      return new Response("{}");
    }) as typeof fetch;
    const res = await worker.fetch(relay({ text: "👆 ضغط على واتساب" }), { DB: db, TELEGRAM_BOT_TOKEN: "tok", TELEGRAM_CHAT_ID: "42" });
    assert.equal(res.status, 204);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.url, "https://api.telegram.org/bottok/sendMessage");
    assert.deepEqual([sent[0]?.body.chat_id, sent[0]?.body.text], ["42", "👆 ضغط على واتساب"]);
  });

  it("sends nothing without the secrets, for an empty text or for another method", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response("{}");
    }) as typeof fetch;
    assert.equal((await worker.fetch(relay({ text: "x" }), { DB: db })).status, 204);
    assert.equal((await worker.fetch(relay({ text: "" }), { DB: db, TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" })).status, 204);
    assert.equal((await worker.fetch(relay(null, "GET"), { DB: db, TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" })).status, 204);
    assert.equal(calls, 0);
  });

  it("a Telegram failure never fails the relay", async () => {
    globalThis.fetch = (async () => new Response("no", { status: 500 })) as typeof fetch;
    const res = await worker.fetch(relay({ text: "x" }), { DB: db, TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" });
    assert.equal(res.status, 204);
  });
});
