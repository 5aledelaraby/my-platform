// The Cairo and Giza page (lib/cairo.ts, ADR 0022): written by hand, so these checks catch lengths that search engines
// cut, Arabic on the English page, the page missing from the language pairs, typed fees, and claims the business cannot
// keep (a shop to visit, delivery within a day, natural leather for the ready-made belts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PIASTERS_PER_EGP, SHIPPING } from "@platform/commerce";
import { AREAS, CAIRO_PATH, cairo } from "../src/lib/cairo.ts";
import { otherLanguagePath, site } from "../src/site.ts";

const ARABIC = /[؀-ۿ]/;
const length = (s: string) => [...s].length;
const all = (lang: "ar" | "en") => {
  const t = cairo[lang];
  return [t.name, t.h1, t.title, t.description, t.lead, t.waysTitle, ...t.ways.flatMap((w) => [w.t, w.d]), t.areasTitle, t.areasNote, t.cairoLabel, t.gizaLabel, t.designsTitle, t.faqTitle, ...t.faq.flatMap((f) => [f.q, f.a]), t.leatherLink, t.cta, t.whatsapp, ...AREAS[lang].cairo, ...AREAS[lang].giza].join(" ");
};

describe("Cairo and Giza page", () => {
  it("exists in both languages, each pointing at the other", () => {
    assert.deepEqual(otherLanguagePath(CAIRO_PATH), { lang: "ar", path: `/ar${CAIRO_PATH}` });
    assert.deepEqual(otherLanguagePath(`/ar${CAIRO_PATH}`), { lang: "en", path: CAIRO_PATH });
  });

  it("has a title of at most 60 characters and a description of 100 to 160, in both languages", () => {
    for (const lang of ["ar", "en"] as const) {
      const t = cairo[lang];
      assert.ok(length(t.title) <= 60, `${lang} title is ${length(t.title)} characters`);
      assert.ok(length(t.description) >= 100 && length(t.description) <= 160, `${lang} description is ${length(t.description)} characters`);
    }
  });

  it("keeps the languages apart and the brand wording", () => {
    assert.ok(!ARABIC.test(all("en")), "Arabic text on the English page");
    assert.match(cairo.ar.h1, /أحزمة وسط/);
    assert.match(cairo.en.h1, /waist belt/i);
  });

  it("states the fees and days of the store's settings, not typed ones", () => {
    const pounds = (p: number) => String(p / PIASTERS_PER_EGP);
    for (const lang of ["ar", "en"] as const) {
      const text = all(lang);
      for (const n of [pounds(SHIPPING.standard), pounds(SHIPPING.freeOver), pounds(SHIPPING.express), String(site.deliveryDays), String(site.returnDays)]) {
        assert.ok(text.includes(n), `${lang}: ${n} missing`);
      }
    }
  });

  it("promises nothing the business does not do: no shop to visit, no same-day delivery, PU leather for the ready-made belts", () => {
    for (const lang of ["ar", "en"] as const) {
      const text = all(lang);
      assert.doesNotMatch(text, /24 ساعة|نفس اليوم|same[- ]day|24 hours|within a day/i);
      assert.doesNotMatch(text, /زوري محلنا|فرعنا|visit our (shop|store)|our branch/i);
    }
    assert.match(cairo.ar.faq[0]!.a, /مفيش محل/);
    assert.match(cairo.en.faq[0]!.a, /no showroom/i);
    assert.match(cairo.ar.faq.at(-1)!.a, /جلد PU/);
    assert.match(cairo.en.faq.at(-1)!.a, /PU leather/);
  });
});
