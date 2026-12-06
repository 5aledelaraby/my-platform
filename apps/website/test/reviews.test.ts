// Verified reviews on a belt's page (lib/reviews.ts, ADR 0024): the Worker writes approved reviews into the built page.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serializeJsonLd } from "@platform/seo";
import { REVIEWS_SHOWN_FIRST, REVIEWS_SLOT, readReviewData, withReviews } from "../src/lib/reviews.ts";

const ld = serializeJsonLd([
  { "@context": "https://schema.org", "@type": "ProductGroup", productGroupID: "wide-tie", hasVariant: [{ "@type": "Product", sku: "wide-tie-black" }, { url: "https://vicuna-eg.com/x/" }] },
  { "@context": "https://schema.org", "@type": "BreadcrumbList" },
]);
const page = `<html><head><script type="application/ld+json">${ld}</script></head><body><main>…</main>${REVIEWS_SLOT}<section>more</section></body></html>`;
const data = { count: 2, average: 4.5, reviews: [{ name: "منى <b>", rating: 5, body: "جميل جدًا <script>alert(1)</script>", date: "2026-12-06" }, { name: "Sara", rating: 4, body: "Nice belt", date: "2026-12-05" }] };

describe("reviews on a belt's page", () => {
  it("leaves a page with no approved review exactly as built", () => {
    assert.equal(withReviews(page, null, "ar"), page);
    assert.equal(withReviews(page, { count: 0, average: 0, reviews: [] }, "ar"), page);
  });

  it("writes the reviews section, escaping every customer word", () => {
    const out = withReviews(page, data, "ar");
    assert.ok(!out.includes(REVIEWS_SLOT));
    assert.match(out, /آراء العميلات/);
    assert.match(out, /4\.5 من 5 · تقييمين من عميلات/);
    assert.ok(out.includes("جميل جدًا &lt;script&gt;alert(1)&lt;/script&gt;"));
    assert.ok(out.includes("منى &lt;b&gt;"));
    assert.ok(!out.includes("<script>alert(1)"));
    assert.match(withReviews(page, data, "en"), /Customer reviews/);
  });

  it("shows the first five at once and the rest behind a show-more button, which only appears when there are more", () => {
    assert.equal(REVIEWS_SHOWN_FIRST, 5);
    assert.ok(!withReviews(page, data, "ar").includes("reviews-more"), "two reviews: no button");
    const many = { count: 7, average: 5, reviews: Array.from({ length: 7 }, (_, i) => ({ name: `N${i}`, rating: 5, body: `Review number ${i}`, date: "2026-12-06" })) };
    const out = withReviews(page, many, "ar");
    const [before, after] = out.split('<details class="reviews-more">');
    assert.equal((before!.match(/<li>/g) ?? []).length, 5);
    assert.equal((after!.match(/<li>/g) ?? []).length, 2);
    assert.match(after!, /عرض تقييمات أكتر/);
    assert.match(withReviews(page, many, "en"), /Show more reviews/);
  });

  it("puts the count, average and reviews on the page's own product in the JSON-LD, safely serialized", () => {
    const out = withReviews(page, data, "en");
    const json = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(out)![1]!;
    assert.ok(!json.includes("<script>"), "no raw tags inside the JSON-LD");
    const [group, crumbs] = JSON.parse(json) as Array<Record<string, unknown>>;
    const [own, other] = group!["hasVariant"] as Array<Record<string, unknown>>;
    assert.deepEqual(own!["aggregateRating"], { "@type": "AggregateRating", ratingValue: 4.5, reviewCount: 2, bestRating: 5, worstRating: 1 });
    assert.equal((own!["review"] as unknown[]).length, 2);
    assert.equal("aggregateRating" in other!, false, "other colours stay addresses only");
    assert.equal(crumbs!["@type"], "BreadcrumbList");
  });

  it("reads only well-formed API answers", () => {
    assert.equal(readReviewData(null), null);
    assert.equal(readReviewData({ count: "2" }), null);
    const read = readReviewData({ count: 1, average: 5, reviews: [{ name: "a", rating: 9, body: "b", date: "d" }, { name: "a", rating: 5, body: "b", date: "d" }] });
    assert.equal(read?.reviews.length, 1, "a review with an impossible rating is dropped");
  });
});
