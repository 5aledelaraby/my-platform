import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { readNext } from "../src/lib/related.ts";
import type { RelatedInput } from "../src/lib/related.ts";

const g = (slug: string, products: string[], links: string[] = []): RelatedInput => ({ slug, products, links });

describe("read next", () => {
  const list = [
    g("coat", ["black"]),
    g("abaya", ["black", "olive"], ["abaya-belts"]),
    g("ramadan", ["black"], ["abaya-belts"]),
    g("gift", ["black", "red"]),
    g("eid", ["black", "red"], ["abaya-belts"]),
  ];

  it("puts the guides about the same rare topic before the ones that only share a common belt", () => {
    assert.deepEqual(readNext(list, "abaya", 3).map((a) => a.slug), ["eid", "coat", "ramadan"]);
    assert.deepEqual(readNext(list, "coat", 2).map((a) => a.slug), ["ramadan", "abaya"]);
  });

  it("never lists the guide itself or the same guide twice, and the last guide is followed by the first", () => {
    for (const a of list) {
      const next = readNext(list, a.slug, 3).map((x) => x.slug);
      assert.equal(next.length, 3);
      assert.equal(new Set(next).size, 3);
      assert.ok(!next.includes(a.slug));
    }
    assert.equal(readNext(list, "eid", 3).at(-1)?.slug, "coat");
  });

  it("copes with a list too short to choose from, and with an unknown guide", () => {
    assert.deepEqual(readNext([g("one", [])], "one"), []);
    assert.deepEqual(readNext([g("one", []), g("two", [])], "one").map((a) => a.slug), ["two"]);
    assert.deepEqual(readNext(list, "missing"), []);
  });

  it("every guide of the journal is read next after at least one other in its language", () => {
    const dir = new URL("../../../content/articles/", import.meta.url);
    const all = readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => {
      const text = readFileSync(new URL(f, dir), "utf8");
      return {
        lang: /^lang: "(\w+)"$/m.exec(text)?.[1],
        date: /^datePublished: "([\d-]+)"$/m.exec(text)?.[1] ?? "",
        ...g(
          f.replace(/\.md$/, ""),
          [...text.matchAll(/^ {2}- ([a-z0-9-]+)$/gm)].map((m) => m[1]!),
          [...text.matchAll(/\]\(\/(?:ar\/)?collections\/vicuna-belts\/([a-z0-9-]+)\/\)/g)].map((m) => m[1]!),
        ),
      };
    });
    for (const lang of ["ar", "en"]) {
      const guides = all.filter((a) => a.lang === lang).sort((a, b) => b.date.localeCompare(a.date));
      const linked = new Set(guides.flatMap((a) => readNext(guides, a.slug).map((x) => x.slug)));
      assert.deepEqual(guides.map((a) => a.slug).filter((s) => !linked.has(s)), []);
    }
  });
});
