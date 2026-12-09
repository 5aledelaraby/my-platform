// The wholesale page (lib/wholesale.ts, ADR 0020): written by hand, so these checks catch lengths that search engines
// cut, Arabic on the English page, the page missing from the language pairs, and anything the owner did not say
// (a wholesale price, a minimum quantity, a discount or a delivery time).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { WHOLESALE_PATH, wholesale } from "../src/lib/wholesale.ts";
import { otherLanguagePath } from "../src/site.ts";

const ARABIC = /[؀-ۿ]/;
const length = (s: string) => [...s].length;
const all = (lang: "ar" | "en") => {
  const t = wholesale[lang];
  return [t.name, t.h1, t.title, t.description, t.lead, t.whyTitle, ...t.why, t.designsTitle, t.stepsTitle, ...t.steps.flatMap((s) => [s.t, s.d]), t.cta, t.email, t.whatsapp].join(" ");
};

describe("wholesale page", () => {
  it("exists in both languages, each pointing at the other", () => {
    assert.deepEqual(otherLanguagePath(WHOLESALE_PATH), { lang: "ar", path: `/ar${WHOLESALE_PATH}` });
    assert.deepEqual(otherLanguagePath(`/ar${WHOLESALE_PATH}`), { lang: "en", path: WHOLESALE_PATH });
  });

  it("has a title of at most 60 characters and a description of 100 to 160, in both languages", () => {
    for (const lang of ["ar", "en"] as const) {
      const t = wholesale[lang];
      assert.ok(length(t.title) <= 60, `${lang} title is ${length(t.title)} characters`);
      assert.ok(length(t.description) >= 100 && length(t.description) <= 160, `${lang} description is ${length(t.description)} characters`);
    }
  });

  it("keeps the languages apart and the brand wording", () => {
    assert.ok(!ARABIC.test(all("en")), "Arabic text on the English page");
    assert.match(wholesale.ar.h1, /أحزمة وسط/);
    assert.match(wholesale.en.h1, /waist belt/i);
  });

  it("names no wholesale price, minimum, discount or delivery time, and keeps the belts vegan leather", () => {
    for (const lang of ["ar", "en"] as const) {
      const text = all(lang);
      assert.doesNotMatch(text, /\d/, "no number is typed here: the owner answers each buyer");
      assert.doesNotMatch(text, /جنيه|EGP|خصم|discount|حد أدنى|minimum/i);
      assert.doesNotMatch(text, /جلد طبيعي|natural leather|genuine leather/i);
    }
  });
});
