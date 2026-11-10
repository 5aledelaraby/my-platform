import { buildSitemapXml } from "@platform/seo";
import { beltsUrl, products, styles } from "../store.ts";
import { articleUrl, articles } from "../lib/articles.ts";
import { occasions } from "../lib/occasions.ts";
import { JOURNAL_PATH, langPath, site } from "../site.ts";
import { POLICY_IDS, policyPath } from "../policies/index.ts";

export function GET(): Response {
  const paths = [
    ...(["en", "ar"] as const).flatMap((lang) => [
      langPath(lang, "/"),
      beltsUrl(lang),
      ...styles.map((s) => beltsUrl(lang, s.id)),
      ...products.map((p) => beltsUrl(lang, p.id)),
      ...occasions.map((o) => beltsUrl(lang, o.id)),
      langPath(lang, "/about/"),
      langPath(lang, "/contact/"),
      langPath(lang, "/faq/"),
    ]),
    // The policies are English only: one page for both languages.
    ...POLICY_IDS.map((id) => policyPath("en", id)),
    JOURNAL_PATH,
    ...articles.map((a) => articleUrl(a.slug)),
  ];
  const lastmod = new Map<string, string>([
    ...articles.map((a) => [articleUrl(a.slug), a.dateModified ?? a.datePublished] as [string, string]),
    ...POLICY_IDS.map((id) => [policyPath("en", id), site.policiesUpdated] as [string, string]),
  ]);
  const entries = paths.map((p) => {
    const date = lastmod.get(p);
    return date ? { loc: `${site.url}${p}`, lastmod: date } : { loc: `${site.url}${p}` };
  });
  return new Response(buildSitemapXml(entries), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
