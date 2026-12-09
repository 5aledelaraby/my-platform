// /llms-full.txt (lib/llms-full.ts): built from the site's own data, so it must list every belt with its real price
// and link, the whole FAQ, and keep the brand rules (Vegan leather for the ready-made belts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { faqGroups } from "../src/lib/faq.ts";
import { llmsFullText } from "../src/lib/llms-full.ts";
import { beltsUrl, priceOfProduct, products } from "../src/store.ts";
import { site } from "../src/site.ts";

const text = llmsFullText({ en: [{ title: "Guide", slug: "g", description: "d" }], ar: [{ title: "دليل", slug: "a", description: "و" }] });

describe("llms-full.txt", () => {
  it("lists every belt with its price and both links", () => {
    for (const p of products) {
      assert.ok(text.includes(`${site.url}${beltsUrl("en", p.id)}`), p.id);
      assert.ok(text.includes(`${site.url}${beltsUrl("ar", p.id)}`), p.id);
      assert.ok(text.includes(`EGP ${priceOfProduct(p)}`), p.id);
    }
  });
  it("carries the whole FAQ in both languages", () => {
    for (const lang of ["en", "ar"] as const) for (const g of faqGroups(lang)) for (const f of g.items) assert.ok(text.includes(f.a), f.q);
  });
  it("says the ready-made belts are vegan leather", () => {
    assert.match(text, /imported vegan leather/);
    assert.match(text, /جلد مستورد/);
  });
});
