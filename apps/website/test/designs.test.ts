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
    assert.match(infoRows("en", "pattern")[1]![1], /^15 cm wide, 180 cm long\./);
  });
});

describe("product page info rows (listing style)", () => {
  it("lists features, material, size, how to wear, occasions, colours, craft and delivery, all filled", async () => {
    const { productRows } = await import("../src/lib/design-copy.ts");
    const { catalog } = await import("@platform/commerce");
    for (const p of catalog.products) {
      for (const lang of ["en", "ar"] as const) {
        const rows = productRows(lang, p);
        for (const r of rows) assert.ok(r.text.length > 0, `${p.id} ${lang} ${r.title}`);
        assert.equal(rows[0]!.title, lang === "en" ? "Features" : "المميزات");
        assert.ok(rows.some((r) => r.title === (lang === "en" ? "How to wear it" : "كيف ترتدينه")), p.id);
      }
    }
    const wide = productRows("en", catalog.products.find((p) => p.id === "wide-tie-white")!);
    assert.deepEqual(wide.map((r) => r.title), ["Features", "Material", "Size", "How to wear it", "Occasions", "Colours", "Care", "Craft", "Delivery and returns", "Warranty"]);
    assert.match(wide.find((r) => r.title === "Size")!.text, /^14 cm wide, 140 cm long\./);
    assert.ok(wide.find((r) => r.title === "Occasions")!.links!.every((l) => l.href.startsWith("/collections/vicuna-belts/")));
  });
});

describe("product page titles", () => {
  it("start with the design's search words, then the colour and the brand; unique and at most 70 characters", async () => {
    const { productTitle } = await import("../src/store.ts");
    const { catalog } = await import("@platform/commerce");
    for (const lang of ["en", "ar"] as const) {
      const titles = catalog.products.map((p) => productTitle(lang, p));
      assert.equal(new Set(titles).size, titles.length, lang);
      for (const t of titles) {
        assert.ok(t.length <= 70, t);
        assert.ok(lang === "en" ? / Waist Belt .* \| Vicuna$/.test(t) : /^حزام خصر .* \| فيكونا$/.test(t), t);
      }
    }
    assert.equal(productTitle("en", catalog.products.find((p) => p.id === "wide-tie-white")!), "Wide Waist Belt with Wide Tie for Dresses – White | Vicuna");
  });
});
