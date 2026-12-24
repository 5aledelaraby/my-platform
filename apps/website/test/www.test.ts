// www.vicuna-eg.com only sends visitors to vicuna-eg.com. It must never depend on the old site's GitHub Pages again.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import worker, { wwwRedirect } from "../src/worker.ts";
import type { Env } from "../src/worker.ts";

const env: Env = { ASSETS: { fetch: () => Promise.resolve(new Response("page")) } };
const ctx = { waitUntil: () => undefined };
const get = (url: string, method = "GET") => worker.fetch(new Request(url, { method }), env, ctx);

describe("www", () => {
  it("goes to the same page on vicuna-eg.com for good, query kept, and always over https", async () => {
    for (const [from, to] of [
      ["https://www.vicuna-eg.com/", "https://vicuna-eg.com/"],
      ["http://www.vicuna-eg.com/ar/?utm_source=x&add=lace-white:2", "https://vicuna-eg.com/ar/?utm_source=x&add=lace-white:2"],
      ["https://www.vicuna-eg.com/collections/vicuna-belts/", "https://vicuna-eg.com/collections/vicuna-belts/"],
      ["https://www.vicuna-eg.com//evil.example/", "https://vicuna-eg.com//evil.example/"],
    ] as const) {
      const res = await get(from);
      assert.equal(res.status, 301, from);
      assert.equal(res.headers.get("Location"), to);
    }
  });

  it("leaves the live site and staging alone", async () => {
    for (const host of ["vicuna-eg.com", "staging.vicuna-eg.com"]) {
      assert.equal(wwwRedirect(new URL(`https://${host}/`)), null);
      assert.equal((await get(`https://${host}/`)).status, 200);
    }
  });
});
