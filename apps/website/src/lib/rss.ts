// RSS feeds of the journal (owner, 2026-11-16): one per language, /journal/rss.xml (English guides) and
// /journal/rss-ar.xml (Arabic guides), newest first, from the articles' own frontmatter. Readers, Bing and AI tools
// use them to find new guides quickly. Every value is escaped for XML.
import { JOURNAL_PATH, journalPath, site } from "../site.ts";

export interface FeedArticle {
  title: string;
  slug: string;
  description: string;
  datePublished: string;
  dateModified?: string | undefined;
}

const xml = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const rfc822 = (iso: string): string => new Date(`${iso}T09:00:00+02:00`).toUTCString();

export function rssFeed(lang: "en" | "ar", articles: readonly FeedArticle[]): string {
  const ar = lang === "ar";
  const self = `${site.url}${JOURNAL_PATH.replace("style-guides/", "")}${ar ? "rss-ar.xml" : "rss.xml"}`;
  const sorted = [...articles].sort((a, b) => (b.dateModified ?? b.datePublished).localeCompare(a.dateModified ?? a.datePublished));
  const latest = sorted[0];
  const items = sorted.map((a) => {
    const link = `${site.url}${JOURNAL_PATH}${a.slug}/`;
    return `    <item>
      <title>${xml(a.title)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="true">${xml(link)}</guid>
      <description>${xml(a.description)}</description>
      <pubDate>${rfc822(a.datePublished)}</pubDate>
    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(ar ? "فيكونا: دليل أحزمة الوسط" : "Vicuna: waist belt style guides")}</title>
    <link>${xml(`${site.url}${journalPath(lang)}`)}</link>
    <atom:link href="${xml(self)}" rel="self" type="application/rss+xml" />
    <description>${xml(ar ? "مقالات فيكونا عن اختيار أحزمة الوسط وتنسيقها ومقاساتها." : "Vicuna's guides to choosing, sizing and styling women's waist belts.")}</description>
    <language>${ar ? "ar-EG" : "en"}</language>
${latest ? `    <lastBuildDate>${rfc822(latest.dateModified ?? latest.datePublished)}</lastBuildDate>\n` : ""}${items.join("\n")}
  </channel>
</rss>
`;
}
