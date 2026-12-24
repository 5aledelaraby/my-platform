// The site Worker (ADR 0013). Static files are served by Cloudflare's asset handling; this code runs first for the
// pages (wrangler.toml `run_worker_first`), the catalog feed and the sitemap. For the belts pages it asks the order API for the
// live stock and hides sold-out belts (lib/availability.ts, lib/feed.ts): a sold-out product page redirects to its
// design, and the belt leaves every list, the feed and the sitemap until it is restocked. Everything else passes through.
// If the API cannot be reached, pages are served as built: the cart and the API still refuse a sold-out product,
// so nothing can be ordered that is not in stock.
import { catalog } from "@platform/commerce";
import { designPath, hideSoldOut, isSoldOut, productFromPath, sitemapWithoutSoldOut, skipSoldOutSiblings } from "./lib/availability.ts";
import { AR_FEED_PATH, FEED_PATH, LOCAL_FEED_PATH, feedWithStock } from "./lib/feed.ts";
import { ACTIVITY_PATH, ACTIVITY_RELAY_HOST, activityMessage, deviceOf, isRobot, parseActivity } from "./lib/activity.ts";
import { readReviewData, withReviews } from "./lib/reviews.ts";
import type { ReviewData } from "./lib/reviews.ts";

/** The slice of a Workers service binding / assets binding this code uses. */
interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  /** Static assets (wrangler.toml [assets] binding). */
  ASSETS: Fetcher;
  /** The order API Worker (wrangler.toml [[services]]), for GET /api/stock and GET /api/reviews. */
  API?: Fetcher;
  /** Optional, for visit and action notices (lib/activity.ts): a bot of this Worker's own (Cloudflare secrets, never
      in the repo). Without them the notices go through the order API (API binding) to the same bot and chat as the
      orders (owner, 2026-11-16: "the same old bot"). */
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  /** Workers Rate Limiting (wrangler.toml): notices per visitor per minute. */
  ACTIVITY_LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
}

/** The slice of the Workers execution context this code uses. */
interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
}

/** The same notice from the same visit is sent once (per Worker instance, a few seconds). */
const recent = new Map<string, number>();
function repeated(key: string, ms: number): boolean {
  const now = Date.now();
  if (now - (recent.get(key) ?? 0) < ms) return true;
  recent.set(key, now);
  if (recent.size > 2000) recent.clear();
  return false;
}

/** True for any address but the live site: staging, previews, local runs. */
export function isStagingHost(hostname: string): boolean {
  return !hostname.endsWith("vicuna-eg.com") || hostname.startsWith("staging.");
}

/**
 * POST /_activity: one visit or action notice from a page of this site (scripts/activity.ts). Always answers 204 so
 * the page learns nothing; the Telegram message is sent in the background. Skipped on staging, for robots, for other sites'
 * pages, for anything over the per-visitor limit, and when the secrets are not set.
 */
async function activity(request: Request, env: Env, ctx: Ctx): Promise<Response> {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  const ownBot = env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID;
  if (!ownBot && !env.API) return done;
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return done;
  // Owner (2026-12-18): no visit or action notices from the staging site, only from vicuna-eg.com.
  if (isStagingHost(url.hostname)) return done;
  const ua = request.headers.get("User-Agent") ?? "";
  if (isRobot(ua)) return done;
  const raw = await request.text();
  if (raw.length > 2000) return done;
  let event;
  try {
    event = parseActivity(JSON.parse(raw));
  } catch {
    event = null;
  }
  if (!event) return done;
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  if (repeated(`${ip}|${event.sid}|${event.t === "act" ? event.what : event.path}`, 4000)) return done;
  if (env.ACTIVITY_LIMIT && ip) {
    try {
      if (!(await env.ACTIVITY_LIMIT.limit({ key: ip })).success) return done;
    } catch {
      /* limiter unavailable: the per-instance check above still applies */
    }
  }
  const cf = (request as Request & { cf?: { city?: string; country?: string; asOrganization?: string } }).cf;
  const time = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date());
  const text = activityMessage(event, {
    staging: false,
    city: cf?.city,
    country: cf?.country,
    network: cf?.asOrganization,
    device: deviceOf(ua),
    time,
  });
  const sent = ownBot
    ? fetch(`https://api.telegram.org/bot${String(env.TELEGRAM_BOT_TOKEN).trim()}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: String(env.TELEGRAM_CHAT_ID).trim(), text, disable_web_page_preview: true }),
      })
    : env.API!.fetch(
        new Request(`https://${ACTIVITY_RELAY_HOST}/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }),
      );
  ctx.waitUntil(sent.catch(() => undefined));
  return done;
}

const STOCK_TIMEOUT_MS = 1500;
const BELTS_PREFIX = /^\/(?:ar\/)?collections\/vicuna-belts\//;

/** Ids of the catalogue products that are sold out right now, or null when the stock is unknown. */
async function soldOutIds(env: Env, pageUrl: URL): Promise<string[] | null> {
  if (!env.API) return null;
  try {
    const res = await env.API.fetch(
      new Request(new URL("/api/stock", pageUrl), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(STOCK_TIMEOUT_MS) }),
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { stock?: unknown };
    if (!data.stock || typeof data.stock !== "object") return null;
    const stock = data.stock as Record<string, unknown>;
    return catalog.products.filter((p) => isSoldOut(stock, p.id)).map((p) => p.id);
  } catch {
    return null;
  }
}

/** A belt's approved reviews (ADR 0024), or null when there are none or the API does not answer in time. */
async function reviewsOf(env: Env, pageUrl: URL, productId: string): Promise<ReviewData | null> {
  if (!env.API) return null;
  try {
    const res = await env.API.fetch(
      new Request(new URL(`/api/reviews?product=${encodeURIComponent(productId)}`, pageUrl), {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(STOCK_TIMEOUT_MS),
      }),
    );
    return res.ok ? readReviewData(await res.json()) : null;
  } catch {
    return null;
  }
}

/**
 * A versioned file (/v/<hash>/...) is cached for a year (public/_headers), and the assets service puts that header on
 * a "not found" too: a phone or Cloudflare then kept a missing answer for a year (2026-12-06, two look photos showed
 * broken). Any answer under /v/ that is not a success is sent as never to be stored.
 */
export function noStoreIfMissing(res: Response, url: URL): Response {
  if (!url.pathname.startsWith("/v/") || res.ok) return res;
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** The encodings this Worker compresses pages with, best first. */
const ENCODINGS = ["br", "gzip"] as const;

/**
 * A page leaves the Worker already compressed and marked `no-transform` (owner, 2026-10-17, trying it on staging):
 * Cloudflare then adds no script of its own to the page (its "JavaScript Detections" bot check, which cannot be
 * turned off from the dashboard on this plan and costs the phone ~1.5 s of work on a first visit). Because
 * `no-transform` also stops Cloudflare from compressing, the Worker compresses the page itself (Brotli or gzip,
 * as the browser accepts). Anything that is not an HTML page is returned untouched.
 */
export function untransformed(res: Response, request: Request): Response {
  if (!res.body || !(res.headers.get("Content-Type") ?? "").includes("text/html")) return res;
  const out = new Headers(res.headers);
  const cache = out.get("Cache-Control") ?? "public, max-age=0, must-revalidate";
  if (!/\bno-transform\b/.test(cache)) out.set("Cache-Control", `${cache}, no-transform`);
  const cf = (request as Request & { cf?: { clientAcceptEncoding?: string } }).cf;
  const accepted = (cf?.clientAcceptEncoding ?? request.headers.get("Accept-Encoding") ?? "").toLowerCase();
  const encoding = ENCODINGS.find((e) => new RegExp(`(^|[\\s,])${e}($|[\\s,;])`).test(accepted));
  out.delete("Content-Length");
  out.delete("Content-Encoding");
  if (encoding) out.set("Content-Encoding", encoding); // the Workers runtime compresses the body to match
  out.append("Vary", "Accept-Encoding");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

/** The asset, never as "304 not modified": a stored copy may show an older stock state. */
function freshAsset(request: Request, env: Env): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.delete("If-None-Match");
  headers.delete("If-Modified-Since");
  return env.ASSETS.fetch(new Request(request, { headers }));
}

function rewritten(res: Response, body: string): Response {
  const out = new Headers(res.headers);
  out.delete("ETag");
  out.delete("Content-Length");
  out.set("Cache-Control", "no-cache");
  return new Response(body, { status: res.status, headers: out });
}

/** The root address an old /en/ address now lives at (query kept), or null for any other address. */
export function englishRootRedirect(url: URL): string | null {
  if (url.pathname !== "/en" && !url.pathname.startsWith("/en/")) return null;
  return `${url.pathname.slice(3) || "/"}${url.search}`;
}

/** Addresses people type by habit that have no page of their own: "/collections" and "/collections/all" lead to the belts. */
const SHORTCUTS: Readonly<Record<string, string>> = { "/collections": "/collections/vicuna-belts/", "/collections/": "/collections/vicuna-belts/", "/collections/all": "/collections/vicuna-belts/", "/collections/all/": "/collections/vicuna-belts/" };
export function shortcutRedirect(url: URL): string | null {
  const to = SHORTCUTS[url.pathname];
  return to ? `${to}${url.search}` : null;
}

/**
 * Cloudflare's asset handling adds a missing trailing slash ("/ar" -> "/ar/") or drops "index.html" with a 307, a
 * temporary redirect. The move is for good, so it leaves as a 301: search engines and SEO crawlers then keep only the
 * address with the slash instead of reporting a temporary redirect. Any other response passes unchanged.
 */
export function permanentSlash(res: Response, url: URL): Response {
  if (res.status !== 307) return res;
  const location = res.headers.get("Location");
  if (!location) return res;
  const to = new URL(location, url);
  const same = to.origin === url.origin && (to.pathname === `${url.pathname}/` || to.pathname === url.pathname.replace(/index\.html$/, ""));
  if (!same) return res;
  return new Response(null, { status: 301, headers: { Location: location, "Cache-Control": "public, max-age=86400" } });
}

/** The same address on vicuna-eg.com for a www address, or null for any other host. The site has one address only. */
export function wwwRedirect(url: URL): string | null {
  if (url.hostname !== "www.vicuna-eg.com") return null;
  return `https://vicuna-eg.com${url.pathname}${url.search}`;
}

export default {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(request.url);
    const wwwMove = wwwRedirect(url);
    if (wwwMove) return new Response(null, { status: 301, headers: { Location: wwwMove, "Cache-Control": "public, max-age=86400" } });
    if (url.pathname === ACTIVITY_PATH) {
      if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
      return activity(request, env, ctx);
    }
    // The site is English only at the root (owner, 2026-10-19): the old /en/ addresses move there for good.
    const enMove = englishRootRedirect(url) ?? shortcutRedirect(url);
    if (enMove) return new Response(null, { status: 301, headers: { Location: enMove, "Cache-Control": "public, max-age=86400" } });
    const isFeed = url.pathname === FEED_PATH || url.pathname === AR_FEED_PATH || url.pathname === LOCAL_FEED_PATH;
    const isSitemap = url.pathname === "/sitemap.xml";
    const isBelts = BELTS_PREFIX.test(url.pathname);
    if (request.method !== "GET" || !(isFeed || isSitemap || isBelts)) return untransformed(permanentSlash(noStoreIfMissing(await env.ASSETS.fetch(request), url), url), request);

    const page = productFromPath(url.pathname);
    const [file, soldOut, reviews] = await Promise.all([freshAsset(request, env), soldOutIds(env, url), page ? reviewsOf(env, url, page.product.id) : null]);
    if (!soldOut || file.status !== 200) return untransformed(permanentSlash(file, url), request);

    if (page && soldOut.includes(page.product.id)) {
      return new Response(null, { status: 302, headers: { Location: designPath(page.product, page.ar), "Cache-Control": "no-store" } });
    }
    if (isFeed) return rewritten(file, feedWithStock(await file.text(), (id) => soldOut.includes(id)));
    if (isSitemap) return rewritten(file, sitemapWithoutSoldOut(await file.text(), soldOut));
    if (!(file.headers.get("Content-Type") ?? "").includes("text/html")) return file;
    let html = hideSoldOut(await file.text(), soldOut);
    if (page) html = withReviews(skipSoldOutSiblings(html, page.product, page.ar, soldOut), reviews, page.ar ? "ar" : "en");
    return untransformed(rewritten(file, html), request);
  },
};
