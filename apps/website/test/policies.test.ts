import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { SHIPPING, formatEgp } from "@platform/commerce";
import { ARABIC_POLICIES, POLICY_IDS, formatPolicyDate, getPolicy, policyPath } from "../src/policies/index.ts";
import { CAIRO_PATH } from "../src/lib/cairo.ts";
import { site, tracking, whatsappUrl } from "../src/site.ts";

const LANGS = ["en"] as const; // English since 2026-10-20; shipping and returns also in Arabic since 2026-12-06 (ADR 0023)
const all = [
  ...POLICY_IDS.map((id) => ({ id, lang: "en" as const, doc: getPolicy(id) })),
  ...ARABIC_POLICIES.map((id) => ({ id, lang: "ar" as const, doc: getPolicy(id, "ar") })),
];
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

describe("policy pages", () => {
  it("exist for every policy and language, with a title and a description", () => {
    assert.equal(all.length, 7);
    for (const { id, lang, doc } of all) {
      assert.ok(doc.title.length > 3 && doc.description.length > 20 && doc.html.length > 500, `${id}/${lang}`);
    }
    assert.equal(policyPath("ar", "returns"), "/ar/returns/", "shipping and returns have Arabic pages");
    assert.equal(policyPath("ar", "privacy"), "/privacy/", "the other policies are English for both languages");
    assert.equal(getPolicy("privacy", "ar"), getPolicy("privacy"));
    assert.equal(policyPath("en", "privacy"), "/privacy/", "English lives at the root since 2026-10-19");
  });

  it("WhatsApp links go straight to the chat address wa.me redirects to, with the message encoded", () => {
    const base = `https://api.whatsapp.com/send/?phone=${site.whatsappInternational}`;
    assert.equal(whatsappUrl(), `${base}&text&type=phone_number&app_absent=0`);
    assert.equal(whatsappUrl("Hello Vicuna, I have a question"), `${base}&text=Hello%20Vicuna%2C%20I%20have%20a%20question&type=phone_number&app_absent=0`);
    assert.equal(whatsappUrl("أهلاً & شكرًا"), `${base}&text=${encodeURIComponent("أهلاً & شكرًا")}&type=phone_number&app_absent=0`);
    assert.doesNotMatch(getPolicy("returns").html, /wa\.me/);
  });

  it("the delivery time given to Google (handling + transit) keeps the promised working days", () => {
    const [hMin, hMax] = site.handlingDays;
    const [tMin, tMax] = site.transitDays;
    assert.ok(hMin >= 0 && hMin <= hMax && tMin >= 1 && tMin <= tMax, "each range is [min, max]");
    assert.equal(hMax + tMax, site.deliveryDays, "the longest delivery is the one the shipping page promises");
  });

  it("take every number from the shared settings", () => {
    const egp = (v: number) => formatEgp(v);
    const en = getPolicy("shipping").html + getPolicy("returns").html;
    for (const phrase of [
      `EGP ${egp(SHIPPING.standard)}`,
      `EGP ${egp(SHIPPING.express)}`,
      `EGP ${egp(SHIPPING.freeOver)} or more`,
      `within ${site.deliveryDays} working days`,
      `within ${site.returnDays} days of receiving it`,
      `within ${site.refundDays} days of receiving the returned item`,
      `within ${site.defectDays} days of delivery`,
      `within ${site.lateDeliveryDays} days when no date`,
    ]) {
      assert.ok(en.includes(phrase), `en: ${phrase}`);
    }
    {
      const terms = getPolicy("terms").html;
      assert.match(terms, /promo code/i);
      assert.doesNotMatch(terms, /25%|35%/, "the multi-belt offer was withdrawn");
      assert.ok(terms.includes(site.commercialRegister));
      assert.ok(site.taxNumber && terms.includes(site.taxNumber));
      assert.ok(terms.includes(site.consumerAgency.hotline));
    }
  });

  it("have balanced markup and only working internal links", () => {
    const langs = ["en", "ar"] as const;
    const known = new Set(POLICY_IDS.flatMap((id) => langs.map((lang) => policyPath(lang, id))));
    // The shipping page names the next-day districts by linking the Cairo and Giza page (ADR 0022).
    const cairo = new Set([CAIRO_PATH, `/ar${CAIRO_PATH}`]);
    for (const { id, lang, doc } of all) {
      for (const tag of ["p", "ul", "li", "h2", "table", "thead", "tbody", "tr", "th", "td", "b", "a", "bdi"]) {
        assert.equal(count(doc.html, new RegExp(`<${tag}[\\s>]`, "g")), count(doc.html, new RegExp(`</${tag}>`, "g")), `${id}/${lang} <${tag}>`);
      }
      for (const [, href] of doc.html.matchAll(/href="([^"]+)"/g)) {
        if (!href?.startsWith("/")) continue;
        const [path = "", hash] = href.split("#");
        if (cairo.has(path)) {
          assert.equal(path, lang === "ar" ? `/ar${CAIRO_PATH}` : CAIRO_PATH, `${id}/${lang} links the Cairo page in its language`);
          continue;
        }
        assert.ok(known.has(path), `${id}/${lang} links to ${href}`);
        const target = POLICY_IDS.find((p) => policyPath(lang, p) === path);
        assert.ok(target, `${id}/${lang} links to the other language: ${href}`);
        if (hash) assert.ok(getPolicy(target).html.includes(`id="${hash}"`), `${id}/${lang} anchor ${href}`);
      }
    }
  });

  it("follow the brand rules: Latin digits, and natural leather only for made-to-measure belts", () => {
    for (const { id, lang, doc } of all) {
      assert.doesNotMatch(doc.html, /[\u0660-\u0669]/, `${id}/${lang} uses Arabic-Indic digits`);
      if (lang === "en") assert.doesNotMatch(doc.html, /[\u0600-\u06FF]/, `${id}/${lang} has Arabic text on an English page`);
      for (const block of doc.html.split(/<\/(?:li|p)>/)) {
        if (/natural leather/i.test(block)) assert.match(block, /made[- ]to[- ]measure|to measure/i, `${id}: natural leather outside made-to-measure`);
        if (/جلد طبيعي|الجلد الطبيعي/.test(block)) assert.match(block, /على المقاس/, `${id}/ar: natural leather outside made-to-measure`);
      }
    }
    assert.equal(formatPolicyDate("ar", "2026-10-09"), "9 أكتوبر 2026");
  });

  it("the privacy policy names every service that receives order data", () => {
    for (const lang of LANGS) {
      const html = getPolicy("privacy").html;
      for (const service of ["Cloudflare", "Telegram", "WhatsApp", "Gmail", "localStorage"]) assert.ok(html.includes(service), `${lang} ${service}`);
    }
  });
});

describe("privacy and cookie policies match what the site really loads and stores", () => {
  const docs = ["privacy", "cookies"] as const;
  const text = () => docs.map((id) => getPolicy(id).html).join("\n");

  it("name a tag only when it has an ID in site.ts (so TikTok is not mentioned while its ID is empty)", () => {
    const vendors: Array<[keyof typeof tracking, RegExp]> = [
      ["ga4", /Google Analytics/],
      ["meta", /Meta/],
      ["tiktok", /TikTok|_ttp/],
      ["snapchat", /Snap|_scid/],
    ];
    for (const lang of LANGS) {
      for (const [key, re] of vendors) {
        if (tracking[key]) assert.match(text(), re, `${lang}: ${key} is active and must be described`);
        else assert.doesNotMatch(text(), re, `${lang}: ${key} has no ID and must not be mentioned`);
      }
    }
  });

  it("list every cookie of the active tags in both languages, including _ga_* and _fbc", () => {
    for (const lang of LANGS) {
      const html = getPolicy("cookies").html;
      if (tracking.ga4) for (const c of ["_ga", "_ga_*"]) assert.ok(html.includes(`${c}</`), `${lang}: ${c}`);
      if (tracking.meta) for (const c of ["_fbp", "_fbc"]) assert.ok(html.includes(`${c}</`), `${lang}: ${c}`);
      if (tracking.snapchat) assert.ok(html.includes("_scid</"), `${lang}: _scid`);
    }
  });

  it("list every key the site saves in the browser", () => {
    const src = new URL("../src/", import.meta.url).pathname;
    const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => /\.(ts|astro)$/.test(f));
    const keys = new Set<string>();
    for (const f of files) {
      const code = readFileSync(join(src, f), "utf8");
      for (const m of code.matchAll(/(?:KEY\s*=\s*|Storage\.setItem\(\s*)"(vicuna-[a-z0-9-]+)"/g)) keys.add(m[1]!);
      for (const m of code.matchAll(/`(vicuna-[a-z-]+-)\$\{/g)) keys.add(m[1]!);
    }
    assert.ok(keys.size >= 6, `found ${[...keys].join(", ")}`);
    for (const lang of LANGS) {
      const html = getPolicy("cookies").html;
      for (const k of keys) assert.ok(html.includes(k), `${lang}: cookie policy must list ${k}`);
    }
  });
});
