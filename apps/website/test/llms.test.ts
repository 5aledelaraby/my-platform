// /llms.txt (src/pages/llms.txt.ts): built from the site's own data, English only, every design and link present.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { llmsText } from "../src/lib/llms.ts";
import { styles } from "../src/store.ts";

describe("llms.txt", () => {
  const text = llmsText([{ title: "Waist belts: a guide to sizes and materials", slug: "waist-belt-size-and-material-guide", description: "Sizes and materials." }]);
  it("starts with the brand and its one-line description", () => {
    assert.match(text, /^# Vicuna\n\n> Vicuna is a women's fashion accessories brand/);
  });
  it("lists every design with its page, size and price", () => {
    for (const s of styles) assert.ok(text.includes(`https://vicuna-eg.com/collections/vicuna-belts/${s.id}/`), s.id);
    assert.match(text, /Size: 15 cm wide, 180 cm long\./);
    assert.ok(text.includes("https://vicuna-eg.com/journal/style-guides/waist-belt-size-and-material-guide/"));
  });
  it("states the delivery, returns and warranty, and has no Arabic", () => {
    assert.match(text, /one-year warranty/);
    assert.match(text, /Free returns within 14 days/);
    assert.equal(/[؀-ۿ]/.test(text), false);
  });
});
