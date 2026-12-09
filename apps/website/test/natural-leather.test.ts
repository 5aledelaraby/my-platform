// The made-to-measure natural leather page (lib/natural-leather.ts, ADR 0019): written by hand, so these checks catch
// an id that collides with the belts' namespace, lengths that search engines cut, Arabic on the English page, and
// anything the owner did not say (a price, a delivery time, other cities).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { productFromPath } from "../src/lib/availability.ts";
import { NATURAL_LEATHER_ID, naturalLeather } from "../src/lib/natural-leather.ts";
import { occasions } from "../src/lib/occasions.ts";
import { BELTS_PATH, products, styles } from "../src/store.ts";

const ARABIC = /[؀-ۿ]/;
const length = (s: string) => [...s].length;
const all = (lang: "ar" | "en") => {
  const t = naturalLeather[lang];
  return [t.name, t.h1, t.title, t.description, t.lead, t.stepsTitle, ...t.steps.flatMap((s) => [s.t, s.d]), t.compareTitle, t.compare, t.elsewhereTitle, t.elsewhere, t.cta, t.shop, t.whatsapp].join(" ");
};

describe("natural leather page", () => {
  it("has its own id in the belts collection's namespace", () => {
    const taken = new Set([...styles.map((s) => s.id), ...products.map((p) => p.id), ...occasions.map((o) => o.id)]);
    assert.ok(!taken.has(NATURAL_LEATHER_ID));
    assert.equal(productFromPath(`${BELTS_PATH}${NATURAL_LEATHER_ID}/`), null, "the site Worker must not take it for a product page");
  });

  it("has a title of at most 60 characters and a description of 100 to 160, in both languages", () => {
    for (const lang of ["ar", "en"] as const) {
      const t = naturalLeather[lang];
      assert.ok(length(t.title) <= 60, `${lang} title is ${length(t.title)} characters`);
      assert.ok(length(t.description) >= 100 && length(t.description) <= 160, `${lang} description is ${length(t.description)} characters`);
      assert.equal(t.steps.length, 4);
    }
  });

  it("keeps the languages apart and the brand wording", () => {
    assert.ok(!ARABIC.test(all("en")), "Arabic text on the English page");
    assert.match(naturalLeather.ar.h1, /حزام وسط/);
    assert.match(naturalLeather.en.h1, /waist belt/i);
  });

  it("says only what the owner said: Cairo and Giza, measured in person, design and price agreed first", () => {
    for (const lang of ["ar", "en"] as const) {
      const text = all(lang);
      assert.match(text, lang === "ar" ? /القاهرة والجيزة/ : /Cairo and Giza/);
      assert.doesNotMatch(text, /\d/, "no price, size or delivery time is typed here");
      assert.doesNotMatch(text, /جنيه|EGP|ضمان|warranty/i);
    }
    // The ready-made belts stay vegan leather on this page too.
    assert.match(naturalLeather.ar.compare, /جلد/);
    assert.match(naturalLeather.en.compare, /vegan leather/);
  });
});
