// Journal RSS feeds (lib/rss.ts): valid shape, newest first, escaped text, the right language.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rssFeed } from "../src/lib/rss.ts";

const items = [
  { title: "Old & good", slug: "old", description: "A <b> guide", datePublished: "2026-10-01" },
  { title: "New", slug: "new", description: "Newer", datePublished: "2026-10-05", dateModified: "2026-11-16" },
];

describe("rssFeed", () => {
  const en = rssFeed("en", items);
  it("lists the newest first, with links to the guides", () => {
    assert.ok(en.indexOf("<title>New</title>") < en.indexOf("<title>Old &amp; good</title>"));
    assert.ok(en.includes("<link>https://vicuna-eg.com/journal/style-guides/new/</link>"));
    assert.ok(en.includes('href="https://vicuna-eg.com/journal/rss.xml" rel="self"'));
  });
  it("escapes text and states the language", () => {
    assert.ok(en.includes("A &lt;b&gt; guide"));
    assert.ok(en.includes("<language>en</language>"));
    const ar = rssFeed("ar", items);
    assert.ok(ar.includes("<language>ar-EG</language>") && ar.includes("rss-ar.xml"));
  });
});
