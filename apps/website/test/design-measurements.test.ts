// The measurements in a product's structured data (designs.ts `cm`) are the same ones the page shows (`specs`).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { designs } from "../src/lib/designs.ts";

describe("design measurements", () => {
  it("every number in cm appears in the visible sizes, in both languages", () => {
    for (const [id, d] of Object.entries(designs)) {
      if (d.cm?.width) {
        assert.ok(d.specs.en.includes(`${d.cm.width} cm wide`), `${id} en width`);
        assert.ok(d.specs.ar.includes(`العرض ${d.cm.width} سم`), `${id} ar width`);
      }
      if (d.cm?.stretch) {
        assert.ok(d.specs.en.some((x) => x.includes(`stretches it to ${d.cm!.stretch} cm`)), `${id} en stretch`);
        assert.ok(d.specs.ar.some((x) => x.includes(`حتى ${d.cm!.stretch} سم`)), `${id} ar stretch`);
      }
      if (d.cm?.length) {
        assert.ok(d.specs.en.includes(`${d.cm.length} cm long`), `${id} en length`);
        assert.ok(d.specs.ar.includes(`الطول ${d.cm.length} سم`), `${id} ar length`);
      }
    }
  });
  it("wide tie 14 cm, thin tie 10 cm (owner, 2026-10-16), lace 10 x 90 cm", () => {
    assert.equal(designs["wide-tie"]?.cm?.width, 14);
    assert.equal(designs["thin-tie"]?.cm?.width, 10);
    assert.deepEqual(designs["lace"]?.cm, { width: 10, length: 90 }); // owner, 2026-11-16
    assert.deepEqual(designs["ruffle"]?.cm, { width: 12, length: 60, stretch: 140 }); // owner, 2026-11-16
    assert.deepEqual(designs["pattern"]?.cm, { width: 15, length: 180 }); // owner, 2026-11-16
  });
});
