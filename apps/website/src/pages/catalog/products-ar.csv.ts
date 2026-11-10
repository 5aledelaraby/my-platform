// The Arabic product feed for Google Merchant Center: same ids and prices, Arabic text, Arabic pages. See lib/feed.ts.
import { buildFeedCsv } from "../../lib/feed.ts";
import { beltsUrl } from "../../store.ts";
import { site } from "../../site.ts";

export function GET(): Response {
  const csv = buildFeedCsv({
    siteUrl: site.url,
    brand: site.nameEn,
    productUrl: (p) => `${site.url}${beltsUrl("ar", p.id)}`,
    lang: "ar",
  });
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8" } });
}
