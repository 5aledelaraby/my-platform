// Visit and action notices for the owner (owner, 2026-11-16: "every visit and every action on the site sends me a
// Telegram message"). The page script (scripts/activity.ts) posts a small JSON body to ACTIVITY_PATH; the site Worker
// checks it here, adds what Cloudflare knows about the request (city, network, device) and sends one short message.
// Nothing is sent for a visitor who chose "Reject" in Cookie settings, nor for search engines and other robots.

/** Same-origin address the page posts to. Not under /api/* (that path belongs to the order API Worker). */
export const ACTIVITY_PATH = "/_activity";

/** Host the site Worker uses to hand a message to the order API over the service binding (apps/api/src/worker.ts,
    same value there): the order API sends it with the bot and chat it uses for orders. Not a public address. */
export const ACTIVITY_RELAY_HOST = "activity.relay.internal";

export type ActivityEvent =
  | { t: "view"; path: string; title: string; first: boolean; src: string; sid: string }
  | { t: "act"; path: string; title: string; what: string; sid: string };

const MAX = { path: 120, title: 90, what: 140, src: 120, sid: 12 } as const;

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  // Control characters out, spaces collapsed, then cut to length.
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** The event in a posted body, cleaned and cut to length, or null when the body is not one. */
export function parseActivity(body: unknown): ActivityEvent | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const path = text(b["path"], MAX.path);
  const sid = text(b["sid"], MAX.sid).replace(/[^a-z0-9]/gi, "");
  if (!path.startsWith("/")) return null;
  const title = text(b["title"], MAX.title);
  if (b["t"] === "view") return { t: "view", path, title, first: b["first"] === true, src: text(b["src"], MAX.src), sid };
  if (b["t"] === "act") {
    const what = text(b["what"], MAX.what);
    return what ? { t: "act", path, title, what, sid } : null;
  }
  return null;
}

/** Search engines, link previews, page-speed tests and other robots: no message for them. */
export function isRobot(userAgent: string): boolean {
  return !userAgent || /bot|crawl|spider|slurp|preview|lighthouse|pagespeed|headless|inspectiontool|googleother|facebookexternalhit|whatsapp|telegram|curl|wget|python|node-fetch|axios/i.test(userAgent);
}

/** "iPhone, Safari" and the like, from the browser's user agent. */
export function deviceOf(ua: string): string {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Other system";
  const browser = /FBAN|FBAV|FB_IAB/.test(ua) ? "Facebook app" : /Instagram/.test(ua) ? "Instagram app"
    : /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /OPR\//.test(ua) ? "Opera"
    : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "other browser";
  return `${os}, ${browser}`;
}

/** Where a visit came from (Arabic, like the order messages), from the landing address and the referring site. */
export function sourceOf(search: string, referrer: string): string {
  const q = new URLSearchParams(search);
  const campaign = q.get("utm_campaign");
  const tail = campaign ? ` (حملة: ${campaign})` : "";
  const utm = (q.get("utm_source") ?? "").toLowerCase();
  // Whole words only: "ig" or "fb" inside another word ("digital", "big") is not Facebook.
  const word = (re: RegExp): boolean => re.test(utm.replace(/[^a-z0-9]+/g, " "));
  if (q.has("fbclid") || /facebook|instagram/.test(utm) || word(/\b(?:fb|ig|meta)\b/)) return `فيسبوك / إنستجرام (إعلان أو بوست)${tail}`;
  if (q.has("gclid") || q.has("gbraid") || q.has("wbraid") || /google/.test(utm)) return `إعلان جوجل${tail}`;
  if (q.has("ttclid") || /tiktok/.test(utm)) return `تيك توك${tail}`;
  if (q.has("ScCid") || /snap/.test(utm)) return `سناب شات${tail}`;
  // Cart links the owner sends in chats (the cart-link tool tags them utm_source=whatsapp).
  if (/whatsapp/.test(utm)) return `واتساب${tail}`;
  if (utm) return `${utm}${tail}`;
  let host = "";
  try {
    host = referrer ? new URL(referrer).hostname.replace(/^www\./, "") : "";
  } catch {
    host = "";
  }
  if (!host) return "مباشر (كتب العنوان، أو لينك محفوظ، أو من تطبيق)";
  if (/(^|\.)google\./.test(host)) return "بحث جوجل";
  if (/bing\.com|yahoo\.|duckduckgo/.test(host)) return `بحث (${host})`;
  if (/facebook\.com|fb\.com|instagram\.com/.test(host)) return `فيسبوك / إنستجرام (${host})`;
  if (/whatsapp/.test(host)) return "واتساب";
  if (/tiktok/.test(host)) return "تيك توك";
  return `لينك من ${host}`;
}

export interface RequestFacts {
  staging: boolean;
  city?: string | undefined;
  country?: string | undefined;
  network?: string | undefined;
  device: string;
  /** Time in Cairo, already formatted. */
  time: string;
}

/** First line of every message from staging, so a test visit is never taken for a real one. */
export const ACTIVITY_STAGING_TAG = "🧪 تجربة من موقع الـ staging";

/**
 * One sign per visit, so the messages of one visitor are easy to follow in the chat (2026-12-01: the random visit code
 * read as noise). The same visit always gets the same sign; two visits at once rarely share one.
 */
const SIGNS = ["🦋", "🌷", "🍀", "🌙", "⭐", "🍒", "🌻", "🐬", "🍋", "🌈", "🎈", "🐞", "🌵", "🍉", "🦚", "🌸", "🍄", "🐳", "🍓", "🌼", "🦄", "🍇", "🐢", "🌺", "🍑", "🐠", "🌴", "🍁", "🐝", "🥥"];

export function visitSign(sid: string): string {
  let h = 0;
  for (const c of sid) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return sid ? SIGNS[h % SIGNS.length]! : "👤";
}

/** The country's name in Arabic ("EG" → "مصر"), or the code when the runtime has no names. */
function countryName(code: string | undefined): string | undefined {
  if (!code) return undefined;
  try {
    return new Intl.DisplayNames(["ar"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * The Telegram message for one event, in Arabic like the order messages (2026-12-01: shorter and clearer). A visit's
 * first page has the full picture (where the visitor came from, the page, device, rough place, time); every later page
 * or action is one or two lines under the visit's sign. Pages are named by their title, never by their address.
 */
export function activityMessage(e: ActivityEvent, f: RequestFacts): string {
  const sign = visitSign(e.sid);
  const page = e.title || e.path;
  if (e.t === "view" && e.first) {
    const place = [f.city, countryName(f.country)].filter(Boolean).join("، ");
    return [
      f.staging && ACTIVITY_STAGING_TAG,
      `${sign} زائر جديد`,
      e.src && `جاي من: ${e.src}`,
      `فتح: ${page}`,
      `📱 ${f.device}${place ? ` · 📍 ${place} (تقريبًا)` : ""}${f.network ? ` · ${f.network}` : ""}`,
      `🕒 ${f.time}`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [f.staging && ACTIVITY_STAGING_TAG, e.t === "view" ? `${sign} فتح: ${page}` : `${sign} ${e.what}\nفي صفحة: ${page}`]
    .filter(Boolean)
    .join("\n");
}
