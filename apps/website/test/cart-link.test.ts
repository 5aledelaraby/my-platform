// Cart links (lib/cart-link.ts): only real belt ids, sane quantities within the order limits, and a link that goes
// back through the same parser.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LIMITS } from "@platform/commerce";
import { cartLink, parseAddParam } from "../src/lib/cart-link.ts";
import { products } from "../src/store.ts";

const known = (id: string) => products.some((p) => p.id === id);

describe("cart links", () => {
  it("reads ids with optional quantities and merges repeats", () => {
    assert.deepEqual(parseAddParam("wide-tie-black", known), [{ id: "wide-tie-black", quantity: 1 }]);
    assert.deepEqual(parseAddParam("wide-tie-black:2,lace-white", known), [{ id: "wide-tie-black", quantity: 2 }, { id: "lace-white", quantity: 1 }]);
    assert.deepEqual(parseAddParam("lace-white,lace-white:2", known), [{ id: "lace-white", quantity: 3 }]);
  });
  it("ignores unknown ids, junk and empty values, and caps quantities", () => {
    assert.deepEqual(parseAddParam(null, known), []);
    assert.deepEqual(parseAddParam("not-a-belt,<script>,wide-tie-black:0", known), [{ id: "wide-tie-black", quantity: 1 }]);
    assert.equal(parseAddParam("wide-tie-black:99", known)[0]!.quantity, LIMITS.maxTotalQuantity);
    const many = products.map((p) => p.id).join(",");
    assert.ok(parseAddParam(many, known).length <= LIMITS.maxDistinctItems);
  });
  it("builds a link the parser reads back", () => {
    const items = [{ id: "wide-tie-black", quantity: 2 }, { id: "lace-white", quantity: 1 }];
    const link = cartLink("ar", items);
    assert.equal(link, "https://vicuna-eg.com/ar/collections/vicuna-belts/?add=wide-tie-black:2,lace-white");
    assert.deepEqual(parseAddParam(new URL(link).searchParams.get("add"), known), items);
  });
});
