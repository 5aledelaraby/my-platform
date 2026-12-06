// Verified reviews on a belt's page (ADR 0024). The order API keeps them; only the ones the owner approved come back
// from GET /api/reviews?product=<id>, and the site Worker writes them into the built page before it leaves: a section
// in place of the empty slot, and the count, average and latest reviews on the page's own product in its JSON-LD. Both
// are in the HTML search engines and visitors get (never added by a script in the browser). A belt with no approved
// review is left exactly as built: no stars, no empty section.
import { serializeJsonLd } from "@platform/seo";
import type { JsonLd } from "@platform/seo";
import type { Lang } from "../site.ts";

/** The empty element ProductPage.astro leaves where the reviews go. */
export const REVIEWS_SLOT = "<div data-reviews-slot></div>";

export interface ReviewData {
  count: number;
  average: number;
  reviews: ReadonlyArray<{ name: string; rating: number; body: string; date: string }>;
}

/** The API's answer, checked: anything malformed counts as no reviews. */
export function readReviewData(v: unknown): ReviewData | null {
  if (typeof v !== "object" || v === null) return null;
  const d = v as Record<string, unknown>;
  if (typeof d["count"] !== "number" || typeof d["average"] !== "number" || !Array.isArray(d["reviews"])) return null;
  const reviews = (d["reviews"] as unknown[]).filter(
    (r): r is ReviewData["reviews"][number] =>
      typeof r === "object" && r !== null &&
      typeof (r as Record<string, unknown>)["name"] === "string" &&
      typeof (r as Record<string, unknown>)["body"] === "string" &&
      typeof (r as Record<string, unknown>)["date"] === "string" &&
      Number.isInteger((r as Record<string, unknown>)["rating"]) &&
      ((r as Record<string, unknown>)["rating"] as number) >= 1 &&
      ((r as Record<string, unknown>)["rating"] as number) <= 5,
  );
  return { count: d["count"] as number, average: d["average"] as number, reviews };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

function dateText(lang: Lang, iso: string): string {
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: lang === "ar" ? "long" : "medium", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  } catch {
    return iso;
  }
}

/** "تقييم واحد", "تقييمين", "3 تقييمات", "11 تقييم": the way Arabic counts. */
const arCount = (n: number) => (n === 1 ? "تقييم واحد" : n === 2 ? "تقييمين" : n <= 10 ? `${n} تقييمات` : `${n} تقييم`);

/** Reviews shown before "Show more reviews" (owner, 2026-12-06: 20 reviews took about four phone screens). */
export const REVIEWS_SHOWN_FIRST = 5;

/**
 * The reviews section, every customer word escaped. The average is written as a number, never rounded into stars. The
 * first REVIEWS_SHOWN_FIRST reviews show at once; the rest wait behind a "Show more reviews" button (a plain <details>,
 * no script), still in the page for search engines and screen readers.
 */
export function reviewsSection(data: ReviewData, lang: Lang): string {
  const ar = lang === "ar";
  const avg = data.average.toFixed(1);
  const summary = ar
    ? `${avg} من 5 · ${arCount(data.count)} من عميلات استلمن طلباتهن`
    : `${avg} out of 5 · ${data.count} ${data.count === 1 ? "review" : "reviews"} from customers who received their orders`;
  const item = (r: ReviewData["reviews"][number]) =>
    `<li><p class="review-stars" aria-label="${ar ? `${r.rating} من 5` : `${r.rating} out of 5`}">${stars(r.rating)}</p>` +
    `<p class="review-body">${escapeHtml(r.body)}</p>` +
    `<p class="review-meta">${escapeHtml(r.name)} · ${escapeHtml(dateText(lang, r.date))}</p></li>`;
  const first = data.reviews.slice(0, REVIEWS_SHOWN_FIRST).map(item).join("");
  const rest = data.reviews.slice(REVIEWS_SHOWN_FIRST).map(item).join("");
  const more = rest
    ? `<details class="reviews-more"><summary class="btn btn-white">${ar ? "عرض تقييمات أكتر" : "Show more reviews"}</summary><ul class="reviews-list">${rest}</ul></details>`
    : "";
  return (
    `<section class="wrap product-reviews" aria-labelledby="reviews-title">` +
    `<h2 id="reviews-title" class="section-title">${ar ? "آراء العميلات" : "Customer reviews"}</h2>` +
    `<p class="reviews-summary"><span class="review-stars" aria-hidden="true">★</span> ${summary}</p>` +
    `<ul class="reviews-list">${first}</ul>${more}</section>`
  );
}

const LD = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;

/** The page with its approved reviews, or the page unchanged when there are none. */
export function withReviews(html: string, data: ReviewData | null, lang: Lang): string {
  if (!data || data.count < 1 || data.reviews.length === 0 || !html.includes(REVIEWS_SLOT)) return html;
  let out = html.replace(REVIEWS_SLOT, reviewsSection(data, lang));
  out = out.replace(LD, (whole, json: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      return whole;
    }
    const list = Array.isArray(parsed) ? (parsed as JsonLd[]) : [parsed as JsonLd];
    const group = list.find((d) => d["@type"] === "ProductGroup");
    const variant = (group?.["hasVariant"] as JsonLd[] | undefined)?.[0];
    if (!variant) return whole;
    variant["aggregateRating"] = { "@type": "AggregateRating", ratingValue: data.average, reviewCount: data.count, bestRating: 5, worstRating: 1 };
    variant["review"] = data.reviews.slice(0, 10).map((r) => ({
      "@type": "Review",
      reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      author: { "@type": "Person", name: r.name },
      datePublished: r.date,
      reviewBody: r.body,
    }));
    return `<script type="application/ld+json">${serializeJsonLd(Array.isArray(parsed) ? list : list[0]!)}</script>`;
  });
  return out;
}
