import { buildSitemapXml } from "@platform/seo";
import { beltsUrl, coverOf, imageOf, products, styles } from "../store.ts";
import { articleUrl, articles } from "../lib/articles.ts";
import { looksOf } from "../lib/looks.ts";
import { occasions } from "../lib/occasions.ts";
import { NATURAL_LEATHER_ID } from "../lib/natural-leather.ts";
import { WHOLESALE_PATH } from "../lib/wholesale.ts";
import { CAIRO_PATH } from "../lib/cairo.ts";
import { journalPath, langPath, site } from "../site.ts";
import { ARABIC_POLICIES, POLICY_IDS, policyPath } from "../policies/index.ts";
import type { CatalogProduct } from "@platform/commerce";

const abs = (path: string): string => `${site.url}${path}`;
/** A belt's photos as its product page shows them: the belt, then the on-model photos (largest copy). */
const photosOf = (p: CatalogProduct): string[] => [imageOf(p), ...looksOf(p).map((l) => l.src.replace(/-640\.webp$/, "-1200.webp"))].map(abs);

export function GET(): Response {
  // Photos listed with their page help Google Images find them (people in Egypt search "صور حزام فستان").
  const images = new Map<string, string[]>();
  const paths = [
    ...(["en", "ar"] as const).flatMap((lang) => [
      langPath(lang, "/"),
      beltsUrl(lang),
      ...styles.map((s) => {
        images.set(beltsUrl(lang, s.id), [abs(imageOf(coverOf(s.id)))]);
        return beltsUrl(lang, s.id);
      }),
      ...products.map((p) => {
        images.set(beltsUrl(lang, p.id), photosOf(p));
        return beltsUrl(lang, p.id);
      }),
      ...occasions.map((o) => beltsUrl(lang, o.id)),
      beltsUrl(lang, NATURAL_LEATHER_ID),
      langPath(lang, WHOLESALE_PATH),
      langPath(lang, CAIRO_PATH),
      langPath(lang, "/about/"),
      langPath(lang, "/contact/"),
      langPath(lang, "/faq/"),
    ]),
    // The policies: English, plus Arabic pages for shipping and returns (ADR 0023).
    ...POLICY_IDS.map((id) => policyPath("en", id)),
    ...ARABIC_POLICIES.map((id) => policyPath("ar", id)),
    journalPath("en"),
    journalPath("ar"),
    ...articles.map((a) => {
      images.set(articleUrl(a.slug), [abs(a.image)]);
      return articleUrl(a.slug);
    }),
  ];
  const lastmod = new Map<string, string>([
    ...articles.map((a) => [articleUrl(a.slug), a.dateModified ?? a.datePublished] as [string, string]),
    ...POLICY_IDS.map((id) => [policyPath("en", id), site.policiesUpdated] as [string, string]),
    ...ARABIC_POLICIES.map((id) => [policyPath("ar", id), site.policiesUpdated] as [string, string]),
  ]);
  const entries = paths.map((p) => {
    const date = lastmod.get(p);
    return { loc: abs(p), ...(date ? { lastmod: date } : {}), ...(images.has(p) ? { images: images.get(p) } : {}) };
  });
  return new Response(buildSitemapXml(entries), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
