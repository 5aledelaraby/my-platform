// The Arabic guides as an RSS feed (lib/rss.ts).
import { articlesIn } from "../../lib/articles.ts";
import { rssFeed } from "../../lib/rss.ts";

export function GET(): Response {
  return new Response(rssFeed("ar", articlesIn("ar")), { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
