// The Cairo and Giza page (lib/cairo.ts, ADR 0022): written by hand, so these checks catch lengths that search engines
// cut, Arabic on the English page, the page missing from the language pairs, typed fees, and claims the business cannot
// keep (same-day delivery, natural leather for the ready-made belts); the shop is the office address (owner, 2026-12-06).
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

  it("promises only what the business does: the shop at the office address, next-day express, no same-day delivery, vegan leather for the ready-made belts", () => {
    for (const lang of ["ar", "en"] as const) {
      const text = all(lang);
      assert.doesNotMatch(text, /24 ساعة|نفس اليوم|same[- ]day|24 hours|within a day/i);
    }
    assert.ok(cairo.ar.faq[0]!.a.includes(site.addressAr), "the shop is the office (owner, 2026-12-06)");
    assert.ok(cairo.en.faq[0]!.a.includes(site.addressEn));
    assert.match(cairo.ar.ways[0]!.d, /تاني يوم/);
    assert.match(cairo.en.ways[0]!.d, /the day after/);
    assert.match(cairo.ar.faq.at(-1)!.a, /جلد/);
    assert.match(cairo.en.faq.at(-1)!.a, /vegan leather/);
  });
});
