// Cloudflare Worker entry point. Wires the real dependencies (D1, clock, crypto) into the pure handler.
import { SHIPPING, lookupProduct } from "@platform/commerce";
import { accessVerifier } from "./access.ts";
import { backupErrorLabel, backupFailedMessage, backupSavedMessage, saveBackup } from "./backup.ts";
import { createAdminHandler } from "./admin.ts";
import { createHandler } from "./handler.ts";
import { metaPurchaseReporter } from "./meta.ts";
import { SITE_CHECKS, failedChecks, watch } from "./scheduled.ts";
import type { BucketLike } from "./scheduled.ts";
import { STAGING_TAG, formatOrderMessage, formatPaymentMessage, formatStatusMessage, tagged, telegramSender } from "./notify.ts";
import { formatReviewMessage } from "./reviews.ts";
import { paypalApi } from "./paypal.ts";
import { d1Repository } from "./repository.ts";
import type { D1Like } from "./repository.ts";

interface Env {
  /** D1 database binding (see wrangler.toml): live orders and stock. */
  DB: D1Like;
  /** Staging's own database, used for every request on STAGING_HOST. */
  DB_STAGING?: D1Like;
  /** Hostname of the staging site, e.g. "staging.vicuna-eg.com" (wrangler.toml [vars]). */
  STAGING_HOST?: string;
  /** Comma-separated exact origins, e.g. "https://vicuna-eg.com,https://staging.vicuna-eg.com". */
  ALLOWED_ORIGINS?: string;
  /** Secret (Cloudflare dashboard: Settings > Variables and Secrets). Never in git. */
  TELEGRAM_BOT_TOKEN?: string;
  /** The owner's Telegram chat id. Not secret, but set in the dashboard next to the token. */
  TELEGRAM_CHAT_ID?: string;
  /** Cloudflare Access (Zero Trust) for the admin host. Set all three as Secrets in the dashboard. */
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  /** Comma-separated owner emails allowed into the admin. */
  ADMIN_EMAILS?: string;
  /** Hostname that serves the admin only, e.g. "admin.vicuna-eg.com" (wrangler.toml [vars]). */
  ADMIN_HOST?: string;
  /** Meta dataset (Pixel) id for the Conversions API (wrangler.toml [vars]; public, the same id the site's Pixel uses). */
  META_PIXEL_ID?: string;
  /** Secret (dashboard): the Conversions API access token from Events Manager. Without it nothing is sent to Meta. */
  META_TOKEN?: string;
  /** Optional (dashboard): Events Manager test code. Orders on staging go to Meta only with it, as test events. */
  META_TEST_EVENT_CODE?: string;
  /** Private R2 bucket `vicuna-backups` (wrangler.toml [[r2_buckets]]): daily backups and the site watch's state. */
  BACKUPS?: BucketLike;
  /** Secret (dashboard), optional: the owner's long random password that encrypts the daily backups (backup.ts). */
  BACKUP_KEY?: string;
  /** Workers Rate Limiting bindings (wrangler.toml [[ratelimits]]): orders and promo-code checks per visitor. */
  ORDER_LIMIT?: RateLimiter;
  PROMO_LIMIT?: RateLimiter;
  PAYMENT_LIMIT?: RateLimiter;
  /** Reviews (ADR 0024): 5 a minute per visitor. */
  REVIEW_LIMIT?: RateLimiter;
  /**
   * PayPal (ADR 0014), set in the dashboard. The live site uses the live app: PAYPAL_CLIENT_ID (Text, public) and
   * PAYPAL_CLIENT_SECRET (Secret). Staging uses only the sandbox app: PAYPAL_SANDBOX_CLIENT_ID and
   * PAYPAL_SANDBOX_CLIENT_SECRET, so a test never takes real money. A site without its pair has no PayPal.
   */
  PAYPAL_CLIENT_ID?: string;
  PAYPAL_CLIENT_SECRET?: string;
  PAYPAL_SANDBOX_CLIENT_ID?: string;
  PAYPAL_SANDBOX_CLIENT_SECRET?: string;
}

/** The slice of the Workers rate limiting binding this app uses. */
interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** The slice of the Workers ExecutionContext this app uses. */
interface Ctx {
  waitUntil(work: Promise<unknown>): void;
}

/**
 * Visit and action notices from the site Worker (apps/website/src/worker.ts, owner 2026-11-16), relayed over the
 * service binding so they reach the same Telegram bot and chat as the orders. The host below is not on any public
 * route of this Worker, so only the site Worker can reach it. The site Worker writes the message; this only sends it.
 */
export const ACTIVITY_RELAY_HOST = "activity.relay.internal";
async function relayActivity(request: Request, token: string | undefined, chatId: string | undefined, ctx?: Ctx): Promise<Response> {
  const done = new Response(null, { status: 204 });
  if (request.method !== "POST" || !token || !chatId) return done;
  let text = "";
  try {
    const body = (await request.json()) as { text?: unknown };
    text = typeof body.text === "string" ? body.text.slice(0, 4000) : "";
  } catch {
    text = "";
  }
  if (!text) return done;
  // eslint-disable-next-line no-console
  const work = telegramSender(token, chatId)(text).catch((e: unknown) => console.error("activity_error", e instanceof Error ? e.message : "unknown"));
  if (ctx) ctx.waitUntil(work);
  else await work;
  return done;
}

/** Cron schedules (wrangler.toml [triggers]); scheduled.ts has the jobs. */
export const DAILY_BACKUP_CRON = "0 1 * * *";
export const HOURLY_WATCH_CRON = "0 * * * *";

export default {
  /** Cron Triggers: the daily backup and the hourly site watch, both reported to the owner's Telegram chat. */
  async scheduled(event: { cron: string; scheduledTime: number }, env: Env): Promise<void> {
    const token = env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = env.TELEGRAM_CHAT_ID?.trim();
    // eslint-disable-next-line no-console
    const report = (name: string) => console.error("scheduled_error", name);
    const now = new Date(event.scheduledTime);
    const label = (error: unknown) => (error instanceof Error ? error.message : "unknown");
    if (event.cron === DAILY_BACKUP_CRON) {
      // Customers' data goes to the private bucket only; the owner's chat gets a line without any of it (ADR 0027).
      const send = token && chatId ? telegramSender(token, chatId) : null;
      let text: string;
      try {
        if (!env.BACKUPS) throw new Error("backup_bucket_not_configured");
        text = backupSavedMessage(await saveBackup(env.DB, env.BACKUPS, env.BACKUP_KEY?.trim() || undefined, now), now);
      } catch (error) {
        const why = backupErrorLabel(error);
        report(`backup:${why}`);
        text = backupFailedMessage(why, now);
      }
      if (send) await send(text).catch((e: unknown) => report(`backup_telegram:${label(e)}`));
    } else if (event.cron === HOURLY_WATCH_CRON) {
      if (!token || !chatId || !env.BACKUPS) return report("watch:not_configured");
      try {
        await watch(await failedChecks(SITE_CHECKS), env.BACKUPS, telegramSender(token, chatId), now);
      } catch (error) {
        report(`watch:${label(error)}`);
      }
    }
  },

  fetch(request: Request, env: Env, ctx?: Ctx): Promise<Response> {
    const token = env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = env.TELEGRAM_CHAT_ID?.trim();
    if (new URL(request.url).hostname === ACTIVITY_RELAY_HOST) return relayActivity(request, token, chatId, ctx);
    // Staging never shares the live database: its requests use DB_STAGING, and without it they are refused.
    const stagingHost = env.STAGING_HOST?.trim().toLowerCase();
    const onStaging = !!stagingHost && new URL(request.url).hostname === stagingHost;
    if (onStaging && !env.DB_STAGING) {
      return Promise.resolve(new Response(JSON.stringify({ error: "staging_database_missing" }), { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }));
    }
    const repository = d1Repository(onStaging && env.DB_STAGING ? env.DB_STAGING : env.DB);
    const now = () => new Date();
    const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));
    // eslint-disable-next-line no-console
    const reportError = (name: string) => console.error("order_error", name);
    // Telegram is on only when both values are set in the dashboard.
    const live = token && chatId ? telegramSender(token, chatId) : null;
    // Orders placed on staging are marked as tests in Telegram.
    const send = live && onStaging ? tagged(live, STAGING_TAG) : live;
    // Meta Conversions API (meta.ts): live orders count for the ads; staging orders are sent only as test events.
    const pixelId = env.META_PIXEL_ID?.trim();
    const capiToken = env.META_TOKEN?.trim();
    const testCode = env.META_TEST_EVENT_CODE?.trim();
    const reportPurchase = pixelId && capiToken && (!onStaging || testCode) ? metaPurchaseReporter(pixelId, capiToken, onStaging ? testCode : undefined) : null;
    const paypalId = (onStaging ? env.PAYPAL_SANDBOX_CLIENT_ID : env.PAYPAL_CLIENT_ID)?.trim();
    const paypalSecret = (onStaging ? env.PAYPAL_SANDBOX_CLIENT_SECRET : env.PAYPAL_CLIENT_SECRET)?.trim();
    const paypal =
      paypalId && paypalSecret ? { api: paypalApi({ clientId: paypalId, secret: paypalSecret, environment: onStaging ? "sandbox" : "live" }), clientId: paypalId } : null;
    const waitUntil = ctx ? { waitUntil: (work: Promise<unknown>) => ctx.waitUntil(work) } : {};
    // The store this API serves (the review links in delivered-order messages): staging's or the live site's origin from
    // ALLOWED_ORIGINS, the live site when none matches.
    const origins = (env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
    const siteOrigin = origins.find((o) => o.includes("staging") === onStaging) ?? "https://vicuna-eg.com";
    const emails = (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);
    const missingSettings = [
      ...(env.ACCESS_TEAM_DOMAIN?.trim() ? [] : ["ACCESS_TEAM_DOMAIN"]),
      ...(env.ACCESS_AUD?.trim() ? [] : ["ACCESS_AUD"]),
      ...(emails.length > 0 ? [] : ["ADMIN_EMAILS"]),
    ];
    const accessReady = missingSettings.length === 0;
    const admin = createAdminHandler({
      repository,
      verify: accessReady ? accessVerifier({ teamDomain: env.ACCESS_TEAM_DOMAIN ?? "", audience: env.ACCESS_AUD ?? "", emails }) : null,
      missingSettings,
      now,
      randomBytes,
      reportError,
      ...(send ? { notifyStatus: (order, from, to) => send(formatStatusMessage(order, from, to, now(), `${siteOrigin}/ar/review/?order=${encodeURIComponent(order.id)}`)) } : {}),
      siteOrigin,
      ...waitUntil,
    });
    const handler = createHandler({
      lookup: lookupProduct,
      shipping: SHIPPING,
      repository,
      admin,
      ...(env.ADMIN_HOST?.trim() ? { adminHost: env.ADMIN_HOST.trim().toLowerCase() } : {}),
      allow: async (kind, key) => {
        const limiter = kind === "order" ? env.ORDER_LIMIT : kind === "promo" ? env.PROMO_LIMIT : kind === "review" ? env.REVIEW_LIMIT : env.PAYMENT_LIMIT;
        return limiter ? (await limiter.limit({ key: `${kind}:${key}` })).success : true;
      },
      // A missing variable means "no browser origin is allowed" (fail closed), not a crash.
      allowedOrigins: (env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean),
      now,
      randomBytes,
      // Error label only. Never log request bodies: they contain customers' personal details.
      reportError,
      ...(send ? { notify: (order) => send(formatOrderMessage(order)) } : {}),
      ...(reportPurchase ? { reportPurchase } : {}),
      ...(paypal ? { paypal } : {}),
      ...(send ? { notifyPayment: (order, state) => send(formatPaymentMessage(order, state, now())) } : {}),
      ...(send ? { notifyReview: (review, productName, via) => send(formatReviewMessage(review, productName, via)) } : {}),
      ...waitUntil,
    });
    return handler(request);
  },
};
