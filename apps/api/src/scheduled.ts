// Scheduled jobs (Cron Triggers in wrangler.toml), owner-approved on 2026-10-17:
//   - every day: a backup of the live database in the private R2 bucket (backup.ts).
//   - every hour: the public site and the API are checked. When something fails the owner gets one Telegram
//     message, then at most one a day while it lasts (owner, 2026-10-17: "every 24 hours"), and one when it is back.
//     The time of the last alert is kept in the bucket (WATCH_STATE_KEY). Nothing is sent while all is well.
// Errors carry only a short label; the Telegram token is used inside telegram calls only and never logged.

/** The slice of an R2 bucket binding these jobs use. */
export interface BucketLike {
  put(key: string, value: string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ text(): Promise<string> } | null>;
  delete(key: string): Promise<void>;
}

/** The time of the last "site has a problem" message, while the problem lasts. */
export const WATCH_STATE_KEY = "watch/last-alert.json";
/** At most one alert a day while a problem lasts. */
export const ALERT_EVERY_MS = 24 * 60 * 60 * 1000;

/** One check of the hourly site watch: a public address and what a healthy answer looks like. */
export interface SiteCheck {
  name: string;
  url: string;
}

export const SITE_CHECKS: readonly SiteCheck[] = [
  { name: "الصفحة الرئيسية", url: "https://vicuna-eg.com/" },
  { name: "صفحة أحزمة الخصر", url: "https://vicuna-eg.com/collections/vicuna-belts/" },
  { name: "الـ API وقاعدة البيانات", url: "https://vicuna-eg.com/api/health" },
];

/** The names of the checks that failed (an error, a timeout or any answer other than 200). */
export async function failedChecks(checks: readonly SiteCheck[], fetchImpl: typeof fetch = fetch, timeoutMs = 15000): Promise<string[]> {
  const results = await Promise.all(
    checks.map(async (c) => {
      try {
        const res = await fetchImpl(c.url, { headers: { "User-Agent": "vicuna-site-watch" }, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
        return res.status === 200 ? null : `${c.name} (${res.status})`;
      } catch {
        return `${c.name} (لا يرد)`;
      }
    }),
  );
  return results.filter((r): r is string => r !== null);
}

/** The owner's alert while the site has a problem. */
export const alertMessage = (failed: readonly string[]): string =>
  ["⚠️ الموقع فيه مشكلة دلوقتي", "", ...failed.map((f) => `- ${f}`), "", "بنفحص كل ساعة. لو المشكلة فضلت، هتوصلك رسالة تانية بعد 24 ساعة، ورسالة أول ما الموقع يرجع."].join("\n");

export const RECOVERED_MESSAGE = "✅ الموقع رجع يشتغل تمام.";

/**
 * Decides what the hourly watch says: an alert when a problem starts or has lasted 24 hours since the last alert,
 * a recovery message when it ends, and nothing otherwise. Keeps the last alert's time in the bucket.
 */
export async function watch(failed: readonly string[], bucket: BucketLike, send: (text: string) => Promise<void>, now: Date): Promise<"alert" | "recovered" | "quiet"> {
  const stored = await bucket.get(WATCH_STATE_KEY);
  const last = stored ? Number((JSON.parse(await stored.text()) as { at?: unknown }).at) : null;
  if (failed.length === 0) {
    if (last === null) return "quiet";
    await send(RECOVERED_MESSAGE);
    await bucket.delete(WATCH_STATE_KEY);
    return "recovered";
  }
  if (last !== null && Number.isFinite(last) && now.getTime() - last < ALERT_EVERY_MS) return "quiet";
  await send(alertMessage(failed));
  await bucket.put(WATCH_STATE_KEY, JSON.stringify({ at: now.getTime() }), { httpMetadata: { contentType: "application/json" } });
  return "alert";
}
