// Product identifiers (lib/identifiers.ts): Vicuna's model numbers, and real barcodes only.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { catalog } from "@platform/commerce";
import { GTINS, isValidGtin, mpnOf } from "../src/lib/identifiers.ts";

describe("product identifiers", () => {
  it("every belt has its own model number, made from its permanent id", () => {
    const mpns = catalog.products.map(mpnOf);
    assert.equal(new Set(mpns).size, mpns.length);
    assert.equal(mpnOf({ id: "wide-tie-white" }), "VCN-WIDE-TIE-WHITE");
  });
  it("checks the GS1 check digit", () => {
    for (const ok of ["4006381333931", "036000291452", "96385074", "10614141000415"]) assert.equal(isValidGtin(ok), true, ok);
    for (const bad of ["4006381333932", "123", "abcdefghijklm", "40063813339311"]) assert.equal(isValidGtin(bad), false, bad);
  });
  it("every barcode on record is a real GTIN of a belt in the catalogue", () => {
    const ids = new Set(catalog.products.map((p) => p.id));
    for (const [id, code] of Object.entries(GTINS)) {
      assert.ok(ids.has(id), id);
      assert.equal(isValidGtin(code), true, `${id} ${code}`);
    }
  });
});
