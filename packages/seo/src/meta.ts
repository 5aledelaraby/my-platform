export const DEPLOY_ENVIRONMENTS = ["production", "staging", "preview"] as const;
export type DeployEnvironment = (typeof DEPLOY_ENVIRONMENTS)[number];

/**
 * Reads the DEPLOY_ENV build variable. There is deliberately no default: a missing or misspelt value throws,
 * so a build can never silently become indexable (or silently drop out of search) because a variable was forgotten.
 */
export function parseDeployEnvironment(value: unknown): DeployEnvironment {
  if (typeof value === "string" && (DEPLOY_ENVIRONMENTS as readonly string[]).includes(value)) {
    return value as DeployEnvironment;
  }
  const got = value === undefined ? "nothing (the variable is not set)" : JSON.stringify(value);
  throw new Error(`DEPLOY_ENV must be one of ${DEPLOY_ENVIRONMENTS.join(", ")}; got ${got}.`);
}

/**
 * Only production may be indexed. Staging and preview deployments must never compete
 * with the real site (duplicate content), so they always get noindex,nofollow.
 * A production page kept out of search on purpose (thank-you, favourites, 404) gets noindex,follow: it stays out of
 * the index, but crawlers still follow its links to the store (owner, 2026-11-10, Ahrefs "Nofollow page").
 */
export function robotsDirective(env: DeployEnvironment, page: { noindex?: boolean } = {}): "index,follow" | "noindex,follow" | "noindex,nofollow" {
  if (env !== "production") return "noindex,nofollow";
  return page.noindex ? "noindex,follow" : "index,follow";
}

/**
 * Canonical URL for a page: site origin + pathname, no query string, no hash,
 * always a leading slash, and a trailing slash for page paths (not for file paths like /sitemap.xml).
 */
export function canonicalUrl(siteUrl: string, pathname: string): string {
  const origin = new URL(siteUrl).origin;
  const path = pathname.split(/[?#]/, 1)[0] ?? "";
  const withLeading = path.startsWith("/") ? path : `/${path}`;
  const lastSegment = withLeading.slice(withLeading.lastIndexOf("/") + 1);
  const isFile = lastSegment.includes(".");
  const normalized = isFile || withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
  return `${origin}${normalized}`;
}

export interface SitemapEntry {
  /** Absolute URL. */
  loc: string;
  /** ISO date (YYYY-MM-DD) or full ISO datetime. */
  lastmod?: string;
  /** Absolute URLs of the photos shown on the page (Google image sitemap extension: image:loc only). */
  images?: readonly string[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** One <url> per line (the site Worker removes sold-out products line by line); its photos follow its lastmod. */
export function buildSitemapXml(entries: readonly SitemapEntry[]): string {
  const withImages = entries.some((e) => e.images?.length);
  const rows = entries
    .map((e) => {
      const lastmod = e.lastmod ? `<lastmod>${escapeXml(e.lastmod)}</lastmod>` : "";
      const images = [...new Set(e.images ?? [])].map((src) => `<image:image><image:loc>${escapeXml(src)}</image:loc></image:image>`).join("");
      return `  <url><loc>${escapeXml(e.loc)}</loc>${lastmod}${images}</url>`;
    })
    .join("\n");
  const ns = withImages ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : "";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${ns}>\n${rows}\n</urlset>\n`;
}
