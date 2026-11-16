// Every design in the catalogue has its size details (lib/designs.ts), and nothing is listed for a design that no
// longer exists.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { designNotes, designsWithNotes, infoRows } from "../src/lib/design-copy.ts";
import { designs } from "../src/lib/designs.ts";
import { productsOfStyle, shadeName, styles } from "../src/store.ts";

describe("design details", () => {
  it("cover exactly the designs in the catalogue", () => {
    assert.deepEqual(Object.keys(designs).sort(), styles.map((s) => s.id).sort());
  });

  it("every design has its styling note, and no note is left for a design that is gone", () => {
    assert.deepEqual([...designsWithNotes].sort(), styles.map((s) => s.id).sort());
  });

  it("design notes name the colours of the catalogue and repeat the product page's rows, in both languages", () => {
    for (const s of styles) {
      for (const lang of ["ar", "en"] as const) {
        const notes = designNotes(lang, s.id);
        assert.ok(notes.heading.length > 0 && notes.wear.length > 0);
        for (const p of productsOfStyle(s.id)) assert.ok(notes.rows[0]![1].includes(shadeName(lang, p)), `${s.id} ${lang}: ${shadeName(lang, p)}`);
        assert.deepEqual(notes.rows.slice(1), infoRows(lang, s.id));
        const text = [notes.heading, notes.wear, ...notes.rows.flat()].join(" ");
        assert.doesNotMatch(text, /جلد طبيعي|genuine leather|real leather|natural leather/i);
        if (lang === "en") assert.doesNotMatch(text, /[\u0600-\u06FF]/, "Arabic text in the English notes");
      }
    }
  });

  it("the size row states the design's own size, or the usual one", () => {
    assert.match(infoRows("en", "wide-tie")[1]![1], /^14 cm wide, 140 cm long\./);
    assert.match(infoRows("ar", "thin-tie")[1]![1], /^العرض 10 سم، طول البطن 90 سم\./);
    assert.match(infoRows("en", "lace")[1]![1], /^10 cm wide, 90 cm long\./);
    assert.match(infoRows("en", "pattern")[1]![1], /^The usual size is 14 cm wide and 140 cm long/);
  });
});
