// Tells Bing, Yandex and the other IndexNow engines that the live site changed, so they crawl it again soon
// (owner, 2026-11-16). Run it after a publish to the public: `node apps/website/scripts/indexnow.mjs`.
// It sends every address in the live sitemap, with the public key file /<key>.txt (public/; the key is not a secret,
// the engines check that the file is on the site). Nothing is sent for staging.
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://vicuna-eg.com";
const here = dirname(fileURLToPath(import.meta.url));
const keyFile = readdirSync(join(here, "../public")).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("No IndexNow key file in public/");
const key = keyFile.slice(0, -4);

const sitemap = await (await fetch(`${SITE}/sitemap.xml`)).text();
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).concat(`${SITE}/llms.txt`);
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: "vicuna-eg.com", key, keyLocation: `${SITE}/${keyFile}`, urlList }),
});
console.log(`IndexNow: ${urlList.length} addresses sent, answer ${res.status} ${res.statusText}`);
if (!res.ok && res.status !== 202) process.exit(1);
