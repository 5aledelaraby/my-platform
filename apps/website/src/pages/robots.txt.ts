import { deployEnvironment } from "../deploy-env.ts";
import { site } from "../site.ts";

export function GET(): Response {
  const production = deployEnvironment() === "production";
  const body = production
    ? `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${site.url}/sitemap.xml\n`
    : // Staging and previews (owner, 2026-12-18: "remove staging from Google"): crawling is allowed on purpose, so Google
      // reads the noindex on every page (meta tag and X-Robots-Tag) and drops them. A Disallow here would hide that
      // noindex and keep already-known addresses in Google as "indexed, though blocked by robots.txt".
      "User-agent: *\nAllow: /\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
