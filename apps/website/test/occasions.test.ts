// The "shop by occasion" pages (lib/occasions.ts, ADR 0018) are written by hand, so these checks catch the usual
// mistakes: a belt that no longer exists, an id that collides with a design or a belt, a title or description of the
// wrong length, Arabic on the English page, or wording the rules forbid.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { productFromPath } from "../src/lib/availability.ts";
import { getOccasion, occasions, productsOfOccasion } from "../src/lib/occasions.ts";
import { BELTS_PATH, products, styles } from "../src/store.ts";

const ARABIC = /[؀-ۿ]/;
const length = (s: string) => [...s].length;

describe("occasion pages", () => {
  it("ids are unique, look like slugs and are not a design or a belt", () => {
    const ids = occasions.map((o) => o.id);
    assert.equal(new Set(ids).size, ids.length);
    const taken = new Set([...styles.map((s) => s.id), ...products.map((p) => p.id)]);
    for (const id of ids) {
      assert.match(id, /^[a-z]+(?:-[a-z]+)*$/);
      assert.ok(!taken.has(id), `${id} is a design or a belt`);
      assert.equal(productFromPath(`${BELTS_PATH}${id}/`), null, "the site Worker must not take it for a product page");
      assert.equal(getOccasion(id)?.id, id);
    }
  });

  for (const o of occasions) {
    describe(o.id, () => {
      it("lists belts of the catalogue, each once, and shows them in catalogue order", () => {
        const known = new Set(products.map((p) => p.id));
        for (const id of o.products) assert.ok(known.has(id), `unknown belt "${id}"`);
        assert.equal(new Set(o.products).size, o.products.length);
        assert.ok(o.products.length >= 4, "a page needs enough belts to choose from");
        const shown = productsOfOccasion(o.id).map((p) => p.id);
        assert.deepEqual(shown, products.map((p) => p.id).filter((id) => o.products.includes(id)));
      });

      it("has a title of at most 60 characters and a description of 100 to 160, in both languages", () => {
        for (const lang of ["ar", "en"] as const) {
          const t = o.text[lang];
          assert.ok(length(t.title) <= 60, `${lang} title is ${length(t.title)} characters`);
          assert.ok(length(t.description) >= 100 && length(t.description) <= 160, `${lang} description is ${length(t.description)} characters`);
          for (const s of [t.name, t.h1, t.lead, t.about, ...t.tips]) assert.ok(s.trim().length > 0);
          assert.ok(t.tips.length >= 2);
        }
      });

      it("keeps the languages apart and follows the wording rules", () => {
        const en = Object.values(o.text.en).flat().join(" ");
        const ar = Object.values(o.text.ar).flat().join(" ");
        assert.ok(!ARABIC.test(en), "Arabic text on the English page");
        assert.ok(ARABIC.test(o.text.ar.h1));
        assert.doesNotMatch(`${ar} ${en}`, /جلد طبيعي|genuine leather|real leather|natural leather/i);
        // AGENTS.md: "حزام وسط" / "أحزمة وسط" in headings, never a bare "حزام".
        assert.match(o.text.ar.h1, /أحزمة وسط|حزام وسط|أحزمة الخصر|حزام خصر/);
        assert.match(o.text.en.h1, /waist belt/i);
      });
    });
  }
});
