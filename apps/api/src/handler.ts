import { LIMITS, buildOrder, generateOrderId, isUsdRate, normalizePromoCode, promoProblem, publicStock, stockShortages, toUsdCents, validateOrderRequest } from "@platform/commerce";
import type { Order, PriceLookup, PromoCode, PromoProblem, ShippingConfig } from "@platform/commerce";
import { BASE_HEADERS, MAX_BODY_BYTES, errorLabel, isRecord, json, readBodyLimited } from "./http.ts";
import { cookieValue } from "./meta.ts";
import type { BrowserSignal, PurchaseReporter } from "./meta.ts";
import type { Notifier } from "./notify.ts";
import { matchesOrder, paymentErrorLabel, paypalStatusOf, readPayment, recordPayment, syncPayment, tellOwner } from "./payments.ts";
import type { PaymentNotifier } from "./payments.ts";
import { PAYPAL_ORDER_ID, PaypalDeclined } from "./paypal.ts";
import type { PaypalApi, PaypalOrderInfo } from "./paypal.ts";
import type { NewReview, OrderRepository } from "./repository.ts";
import { earlierOrder, orderSeed } from "./resend.ts";
import { canReview, canReviewByInvite, parseReview, publicReviews } from "./reviews.ts";
import { MAX_WEBHOOK_BYTES, behindMessage, readWebhookEvent, webhookHeaders } from "./webhook.ts";

export { MAX_BODY_BYTES };

export interface HandlerDeps {
  /** Authoritative prices. The client never sends prices. */
  lookup: PriceLookup;
  shipping: ShippingConfig;
  repository: OrderRepository;
  /** Exact origins allowed to call the API from a browser, e.g. "https://vicuna-eg.com". */
  allowedOrigins: readonly string[];
  now: () => Date;
  randomBytes: (length: number) => Uint8Array;
  /** Receives only a short error label (name and failure kind), never request data (it contains personal details). */
  reportError?: (name: string) => void;
  /** Tells the owner about a stored order (e.g. Telegram). Optional; its failure never fails the order. */
  notify?: Notifier;
  /**
   * Sends the order's Purchase event to Meta from the server (Conversions API, see meta.ts), owner-approved on
   * 2026-10-17. Called only when the order says `consent: true` (the visitor did not turn the tags off). Its failure never
   * fails the order.
   */
  reportPurchase?: PurchaseReporter;
  /** Keeps background work alive after the response (Workers `ctx.waitUntil`). */
  waitUntil?: (work: Promise<unknown>) => void;
  /** Handles the admin (see admin.ts). Without it, admin paths are a plain 404. */
  admin?: (request: Request, path: string) => Promise<Response>;
  /**
   * The only hostname that serves the admin, e.g. "admin.vicuna-eg.com". The admin never shares an origin with
   * the store, so a script on a store page cannot use the owner's Access session.
   */
  adminHost?: string;
  /**
   * Per-visitor rate limits (Workers Rate Limiting). Returns false when this visitor has used up the limit for
   * `kind`. Without it (tests, local dev) nothing is limited. Orders take stock, so floods of fake orders must not
   * be able to empty the shop; promo checks are limited so codes cannot be guessed one after another.
   */
  allow?: (kind: RateKind, key: string) => Promise<boolean>;
  /**
   * PayPal (ADR 0014): the API with this site's credentials (sandbox on staging, live on the live site) and the
   * public client id for the buttons. Without it, or without a dollar rate set in the admin, PayPal is off.
   * `webhookId`: PayPal's id for this site's webhook (ADR 0026); without it the webhook address answers 503.
   */
  paypal?: { api: PaypalApi; clientId: string; webhookId?: string };
  /** Tells the owner what became of a PayPal payment (payments.ts). Never fails the request. */
  notifyPayment?: PaymentNotifier;
  /** Tells the owner about a new review waiting for his decision (ADR 0024). Never fails the request. */
  /** `via` says where the review came from when it is not an order on the site (a one-time review link). */
  notifyReview?: (review: NewReview, productName: string, via?: string) => Promise<void>;
}

export type RateKind = "order" | "promo" | "payment" | "review" | "webhook";

const ID_ATTEMPTS = 5;
const ORDER_ID = /^[A-Z0-9-]{4,40}$/;
/** Public stock is capped at what one order could use, so real quantities on hand are not disclosed. */
const PUBLIC_STOCK_CAP = LIMITS.maxQuantityPerItem;

/** The customer is never told that a code exists but was switched off: it is simply not valid. */
const publicProblem = (p: PromoProblem): PromoProblem => (p === "promo_inactive" ? "invalid_promo" : p);

/** What the customer gets back: no phone, no address. */
function publicOrder(order: Order) {
  return {
    id: order.id,
    createdAt: order.createdAt,
    status: order.status,
    firstName: order.customer.name.split(" ")[0] ?? "",
    items: order.items,
    shippingMethod: order.shippingMethod,
    paymentMethod: order.paymentMethod,
    ...(order.promoCode ? { promoCode: order.promoCode } : {}),
    totals: order.totals,
  };
}

/** The visitor's browser as the order request shows it (IP, user agent, Meta cookies, the page it came from). */
function browserSignal(request: Request, origin: string | null): BrowserSignal {
  const h = request.headers;
  const cookies = h.get("Cookie");
  const referer = h.get("Referer");
  const signal: BrowserSignal = {};
  const ip = h.get("CF-Connecting-IP");
  const userAgent = h.get("User-Agent");
  const fbp = cookieValue(cookies, "_fbp");
  const fbc = cookieValue(cookies, "_fbc");
  if (ip) signal.ip = ip;
  if (userAgent) signal.userAgent = userAgent.slice(0, 500);
  if (fbp) signal.fbp = fbp;
  if (fbc) signal.fbc = fbc;
  // The page on this site the order came from; never another site's address.
  if (origin && referer?.startsWith(`${origin}/`)) signal.sourceUrl = referer.split("#")[0]!.slice(0, 500);
  else if (origin) signal.sourceUrl = `${origin}/`;
  return signal;
}

/**
 * Routes (the optional "/api" prefix is stripped, so the Worker can sit on vicuna-eg.com/api/*):
 *   GET     /health
 *   GET     /stock    tracked products' availability (capped), for the store pages and the cart
 *   GET     /promo?code=X  whether a promo code can be used, and its amount (the cart's preview)
 *   OPTIONS /orders   CORS preflight
 *   POST    /orders   create an order; the same order sent again with the same `requestId` returns the first (resend.ts)
 *   GET     /paypal/config   whether PayPal is on, its public client id and the dollar rate (ADR 0014)
 *   POST    /paypal/orders   {orderId}: a PayPal order for a stored PayPal order's total, in dollars
 *   POST    /paypal/capture  {orderId, paypalOrderId}: takes the approved payment and marks the order paid
 *   POST    /paypal/webhook  PayPal's own messages about a payment (ADR 0026), signature checked at PayPal
 *   (admin)           owner-only, served only on `adminHost` behind Cloudflare Access, see admin.ts
 */
export function createHandler(deps: HandlerDeps): (request: Request) => Promise<Response> {
  /**
   * PayPal (ADR 0014). The amount always comes from the stored order and the owner's rate, never from the browser.
   * A payment is checked at PayPal (our order id, dollars, amount) before the money is taken, so a mismatch never
   * takes money; and the order is marked paid only for the PayPal order recorded for it.
   */
  async function paypalRoute(path: string, body: unknown, cors: Record<string, string>): Promise<Response> {
    const paypal = deps.paypal;
    if (!paypal) return json(503, { error: "paypal_unavailable" }, cors);
    const orderId = isRecord(body) ? body["orderId"] : undefined;
    if (typeof orderId !== "string" || !ORDER_ID.test(orderId)) return json(400, { error: "invalid_request" }, cors);
    try {
      const order = await deps.repository.getOrder(orderId);
      if (!order?.paypal) return json(404, { error: "not_found" }, cors);

      const recorded = order.paypal;

      /**
       * Records the result of a PayPal order whose money was taken (status COMPLETED). The state is always read
       * back from PayPal in full (a capture's own reply may leave fields out), and checked again.
       */
      const settle = async (info: PaypalOrderInfo): Promise<Response> => {
        const capture = info.capture;
        const status = capture ? paypalStatusOf(capture.status) : "DECLINED";
        if (!capture || status === "DECLINED") return json(402, { error: "payment_declined" }, cors);
        if ((status !== "PENDING" && status !== "COMPLETED") || !matchesOrder(order, info)) {
          deps.reportError?.(`paypal_capture_unexpected:${capture.status.replace(/[^A-Z_]/g, "").slice(0, 30)}`);
          return json(502, { error: "payment_unclear" }, cors);
        }
        const result = await recordPayment(deps, order, status, capture.id);
        if (result === "not_found") return json(409, { error: "payment_mismatch" }, cors);
        // Held by PayPal: the webhook and the hourly check follow it from here (ADR 0026).
        return status === "PENDING" ? json(202, { paid: false, pending: true }, cors) : json(200, { paid: true }, cors);
      };

      if (path === "/paypal/orders") {
        if (recorded.paidAt) return json(409, { error: "already_paid" }, cors);
        if (order.status === "cancelled") return json(409, { error: "order_cancelled" }, cors);
        // Never charge twice: if the PayPal order made earlier was already paid (the page lost the answer) or is held by
        // PayPal, record that instead of making a new one. A declined payment took nothing, so she can pay again.
        const earlier = await readPayment(paypal.api, recorded);
        const taken = earlier?.capture ? paypalStatusOf(earlier.capture.status) !== "DECLINED" : earlier?.status === "COMPLETED";
        if (earlier && taken) {
          const settled = await settle(earlier);
          if (settled.status === 200) return json(409, { error: "already_paid" }, cors);
          return settled;
        }
        const rate = await deps.repository.usdRate();
        if (rate === null || !isUsdRate(rate)) return json(503, { error: "paypal_unavailable" }, cors);
        const usdCents = toUsdCents(order.totals.total, rate);
        // A promo code can bring a pickup order to 0: there is nothing to pay, and PayPal refuses an order for $0.00.
        if (usdCents === 0) return json(409, { error: "nothing_to_pay" }, cors);
        const id = await paypal.api.createOrder({ orderId: order.id, usdCents, description: `Vicuna order ${order.id}` });
        if (!(await deps.repository.setPaypalOrder(order.id, id, usdCents))) return json(409, { error: "already_paid" }, cors);
        return json(201, { id, usdCents }, cors);
      }

      // POST /paypal/capture
      const paypalOrderId = isRecord(body) ? body["paypalOrderId"] : undefined;
      if (typeof paypalOrderId !== "string" || !PAYPAL_ORDER_ID.test(paypalOrderId)) return json(400, { error: "invalid_request" }, cors);
      if (recorded.orderId !== paypalOrderId) return json(409, { error: "payment_mismatch" }, cors);
      if (recorded.paidAt) return json(200, { paid: true }, cors);

      const before = await paypal.api.getOrder(paypalOrderId);
      if (!matchesOrder(order, before)) {
        deps.reportError?.("paypal_mismatch");
        return json(409, { error: "payment_mismatch" }, cors);
      }
      if (before.status === "APPROVED") {
        // The owner cancelled the order (its stock is back) after PayPal opened: take no money for it. A payment
        // PayPal already completed is still recorded below, so the owner sees it and can refund it.
        if (order.status === "cancelled") return json(409, { error: "order_cancelled" }, cors);
        await paypal.api.captureOrder(paypalOrderId);
      } else if (before.status !== "COMPLETED") return json(409, { error: "not_approved" }, cors);
      return await settle(await paypal.api.getOrder(paypalOrderId));
    } catch (error) {
      if (error instanceof PaypalDeclined) return json(402, { error: "payment_declined" }, cors);
      const label = paymentErrorLabel(error);
      deps.reportError?.(`paypal_failed:${label}`);
      // PayPal's own labels (HTTP status and issue name, e.g. "paypal_http_422_PAYEE_ACCOUNT_RESTRICTED") carry no
      // secret and no customer data, and tell the owner why PayPal refused; anything else stays hidden.
      return json(502, { error: "paypal_error", ...(label.startsWith("paypal_") ? { detail: label } : {}) }, cors);
    }
  }

  /**
   * PayPal's webhook (ADR 0026, webhook.ts). PayPal sends a message again, up to 25 times over 3 days, until it gets a
   * 2xx answer: so 200 means "done, or not for us", and anything that may work later is an error answer.
   */
  async function paypalWebhook(request: Request, limited: (kind: RateKind) => Promise<boolean>): Promise<Response> {
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, { Allow: "POST" });
    const paypal = deps.paypal;
    if (!paypal?.webhookId) return json(503, { error: "webhook_not_configured" });
    if (await limited("webhook")) return json(429, { error: "too_many_requests" }, { "Retry-After": "60" });
    const raw = await readBodyLimited(request, MAX_WEBHOOK_BYTES);
    if (raw === null) return json(413, { error: "payload_too_large" });
    const event = readWebhookEvent(raw);
    const signature = webhookHeaders(request.headers);
    if (!event || !signature) return json(400, { error: "invalid_request" });
    const ignored = json(200, { ok: true, ignored: true });
    if (!event.announces) return ignored;
    try {
      if (!(await paypal.api.verifyWebhook(signature, paypal.webhookId, raw))) {
        deps.reportError?.("paypal_webhook_bad_signature");
        return json(403, { error: "bad_signature" });
      }
      const id = event.orderId && ORDER_ID.test(event.orderId) ? event.orderId : await deps.repository.findByPaypal(event);
      const order = id ? await deps.repository.getOrder(id) : null;
      if (!order?.paypal) return ignored;
      const { orderId: recordedOrder, captureId: recordedCapture } = order.paypal;
      const other = event.paypalOrderId ? event.paypalOrderId !== recordedOrder : recordedCapture !== null && event.captureId !== recordedCapture;
      if (other) {
        // Money for this order through a PayPal order she replaced meanwhile: never marked paid by itself, but never silent.
        if (event.announces === "COMPLETED") {
          deps.reportError?.("paypal_webhook_unmatched");
          await tellOwner(deps, { ...order, paypal: { ...order.paypal, captureId: event.captureId } }, "unmatched");
        }
        return ignored;
      }
      const found = await syncPayment(deps, paypal.api, order, event.announces === "REVERSED");
      if (behindMessage(found, event.announces)) return json(503, { error: "not_ready" }, { "Retry-After": "60" });
      return json(200, { ok: true });
    } catch (error) {
      deps.reportError?.(`paypal_webhook_failed:${paymentErrorLabel(error)}`);
      return json(503, { error: "try_again" }, { "Retry-After": "60" });
    }
  }

  return async function handle(request) {
    const url = new URL(request.url);

    // Admin host: every path belongs to the admin ("/" page, "/app.js", "/api/..." JSON).
    if (deps.adminHost && url.hostname === deps.adminHost) {
      if (!deps.admin) return json(404, { error: "not_found" });
      const adminPath = url.pathname.replace(/\/+$/, "");
      return deps.admin(request, `/admin${adminPath}`);
    }

    const path = url.pathname.replace(/^\/api(?=\/|$)/, "").replace(/\/+$/, "") || "/";
    // Cloudflare sets CF-Connecting-IP to the visitor's address; it cannot be set by the visitor.
    const visitor = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const limited = async (kind: RateKind) => (deps.allow ? !(await deps.allow(kind, visitor).catch(() => false)) : false);
    const origin = request.headers.get("Origin");
    const originAllowed = origin !== null && deps.allowedOrigins.includes(origin);
    const cors: Record<string, string> = originAllowed
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        }
      : { Vary: "Origin" };

    if (path === "/health") {
      if (request.method !== "GET") return json(405, { error: "method_not_allowed" });
      // Also proves the database migrations are applied (see migrations/). 503 = deploy is ahead of the schema.
      const ready = await deps.repository.schemaReady().catch(() => false);
      return ready ? json(200, { ok: true }) : json(503, { ok: false, error: "schema_outdated" });
    }

    if (path === "/stock") {
      if (request.method !== "GET") return json(405, { error: "method_not_allowed" }, { Allow: "GET" });
      try {
        const stock = await deps.repository.stock();
        return json(200, { stock: publicStock(stock, PUBLIC_STOCK_CAP) }, { ...cors, "Cache-Control": "public, max-age=30" });
      } catch (error) {
        deps.reportError?.(`stock_failed:${errorLabel(error)}`);
        return json(500, { error: "server_error" }, cors);
      }
    }

    if (path === "/promo") {
      if (request.method !== "GET") return json(405, { error: "method_not_allowed" }, { Allow: "GET" });
      const headers = { ...cors, "Cache-Control": "no-store" };
      if (await limited("promo")) return json(429, { error: "too_many_requests" }, { ...headers, "Retry-After": "60" });
      const code = normalizePromoCode(url.searchParams.get("code"));
      if (!code) return json(422, { error: "invalid_promo" }, headers);
      try {
        const found = await deps.repository.getPromo(code);
        // The minimum order is checked by the cart with the returned value, and again by POST /orders.
        const problem = promoProblem(found, Number.MAX_SAFE_INTEGER, deps.now());
        if (problem || !found) return json(422, { error: publicProblem(problem ?? "invalid_promo") }, headers);
        return json(200, { code: found.code, amount: found.amount, minSubtotal: found.minSubtotal }, headers);
      } catch (error) {
        deps.reportError?.(`promo_failed:${errorLabel(error)}`);
        return json(500, { error: "server_error" }, headers);
      }
    }

    if (path === "/paypal/config") {
      if (request.method !== "GET") return json(405, { error: "method_not_allowed" }, { Allow: "GET" });
      const headers = { ...cors, "Cache-Control": "public, max-age=60" };
      if (!deps.paypal) return json(200, { enabled: false }, headers);
      try {
        const rate = await deps.repository.usdRate();
        if (rate === null || !isUsdRate(rate)) return json(200, { enabled: false }, headers);
        return json(200, { enabled: true, clientId: deps.paypal.clientId, usdRate: rate }, headers);
      } catch (error) {
        deps.reportError?.(`paypal_config_failed:${errorLabel(error)}`);
        return json(200, { enabled: false }, { ...cors, "Cache-Control": "no-store" });
      }
    }

    // Called by PayPal's servers, not by a page: no Origin, so it is answered before the browser checks below.
    if (path === "/paypal/webhook") return paypalWebhook(request, limited);

    // Verified reviews (ADR 0024). GET ?product=<id>: the approved ones, for the site Worker to show on the belt's page.
    // POST: a customer reviews a belt from a delivered order, proved by its number and phone; kept until the owner decides.
    if (path === "/reviews") {
      if (request.method === "GET") {
        const product = url.searchParams.get("product") ?? "";
        if (!/^[a-z0-9-]{1,60}$/.test(product)) return json(400, { error: "invalid_product" }, cors);
        try {
          const list = await deps.repository.listReviews({ status: "approved", productId: product, limit: 200 });
          return json(200, publicReviews(list), { ...cors, "Cache-Control": "public, max-age=300" });
        } catch (error) {
          deps.reportError?.(`reviews_failed:${errorLabel(error)}`);
          return json(500, { error: "server_error" }, cors);
        }
      }
      if (request.method === "OPTIONS") {
        return originAllowed ? new Response(null, { status: 204, headers: { ...BASE_HEADERS, ...cors } }) : json(403, { error: "forbidden_origin" });
      }
      if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, { Allow: "GET, POST, OPTIONS" });
      if (!originAllowed) return json(403, { error: "forbidden_origin" });
      if (await limited("review")) return json(429, { error: "too_many_requests" }, { ...cors, "Retry-After": "60" });
      const reviewType = (request.headers.get("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
      if (reviewType !== "application/json") return json(415, { error: "unsupported_media_type" }, cors);
      const reviewRaw = await readBodyLimited(request, MAX_BODY_BYTES);
      if (reviewRaw === null) return json(413, { error: "payload_too_large" }, cors);
      let reviewBody: unknown;
      try {
        reviewBody = JSON.parse(reviewRaw);
      } catch {
        return json(400, { error: "invalid_json" }, cors);
      }
      if (!isRecord(reviewBody)) return json(400, { error: "invalid_request" }, cors);
      if (typeof reviewBody["website"] === "string" && reviewBody["website"].trim() !== "") return json(400, { error: "invalid_request" }, cors);
      const parsed = parseReview(reviewBody);
      if (!parsed.ok) return json(422, { error: "validation_failed", errors: parsed.errors }, cors);
      try {
        const input = parsed.value;
        const reviewId = () => `R-${[...deps.randomBytes(8)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
        // A one-time review link (a customer who bought before the site): no order to check, the link itself is the proof.
        if (input.invite) {
          const invite = await deps.repository.getReviewInvite(input.invite);
          const verdict = canReviewByInvite(invite, input.productId);
          if (verdict !== "ok") return json(422, { error: verdict }, cors);
          const product = deps.lookup(input.productId);
          if (!product) return json(422, { error: "validation_failed", errors: { productId: "invalid" } }, cors);
          const review = { id: reviewId(), orderId: `I-${input.invite}`, productId: input.productId, rating: input.rating, body: input.body, name: input.name };
          if ((await deps.repository.addInvitedReview(input.invite, review, deps.now().toISOString())) === "used") {
            return json(422, { error: "invite_not_found" }, cors);
          }
          if (deps.notifyReview) {
            const sent = deps.notifyReview(review, product.name, `لينك تقييم: ${invite!.label}`).catch((error: unknown) => deps.reportError?.(`notify_failed:${errorLabel(error)}`));
            deps.waitUntil?.(sent);
          }
          return json(201, { ok: true }, cors);
        }
        const order = await deps.repository.getOrder(input.orderId);
        const verdict = canReview(order, order?.status, input);
        if (verdict !== "ok") return json(422, { error: verdict }, cors);
        const review = { id: reviewId(), orderId: input.orderId, productId: input.productId, rating: input.rating, body: input.body, name: input.name };
        const added = await deps.repository.addReview(review, deps.now().toISOString());
        if (added === "exists") return json(409, { error: "already_reviewed" }, cors);
        if (deps.notifyReview) {
          const productName = order?.items.find((i) => i.productId === input.productId)?.name ?? input.productId;
          const sent = deps.notifyReview(review, productName).catch((error: unknown) => deps.reportError?.(`notify_failed:${errorLabel(error)}`));
          deps.waitUntil?.(sent);
        }
        return json(201, { ok: true }, cors);
      } catch (error) {
        deps.reportError?.(`review_failed:${errorLabel(error)}`);
        return json(500, { error: "server_error" }, cors);
      }
    }

    const isPaypal = path === "/paypal/orders" || path === "/paypal/capture";
    if (path !== "/orders" && !isPaypal) return json(404, { error: "not_found" });

    if (request.method === "OPTIONS") {
      return originAllowed ? new Response(null, { status: 204, headers: { ...BASE_HEADERS, ...cors } }) : json(403, { error: "forbidden_origin" });
    }
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, { Allow: "POST, OPTIONS" });

    if (!originAllowed) return json(403, { error: "forbidden_origin" });
    if (await limited(isPaypal ? "payment" : "order")) return json(429, { error: "too_many_requests" }, { ...cors, "Retry-After": "60" });
    // The media type itself must be application/json (parameters such as charset are fine); a header that merely
    // contains the words, e.g. "text/plain; x=application/json", is refused.
    const mediaType = (request.headers.get("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (mediaType !== "application/json") {
      return json(415, { error: "unsupported_media_type" }, cors);
    }
    const declared = Number(request.headers.get("Content-Length") ?? "0");
    if (declared > MAX_BODY_BYTES) return json(413, { error: "payload_too_large" }, cors);

    const raw = await readBodyLimited(request, MAX_BODY_BYTES);
    if (raw === null) return json(413, { error: "payload_too_large" }, cors);

    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return json(400, { error: "invalid_json" }, cors);
    }

    if (isPaypal) return paypalRoute(path, body, cors);

    // Honeypot: real visitors never see or fill this hidden field; bots do.
    if (isRecord(body) && typeof body["website"] === "string" && body["website"].trim() !== "") {
      return json(400, { error: "invalid_request" }, cors);
    }

    const result = validateOrderRequest(body, deps.lookup);
    if (!result.ok) return json(422, { error: "validation_failed", errors: result.errors }, cors);

    try {
      // The answer to an earlier send of this order got lost: give her that order, and store nothing.
      const seed = await orderSeed(isRecord(body) ? body["requestId"] : undefined);
      const resent = async (): Promise<Response | null> => {
        const earlier = seed && (await earlierOrder(deps.repository, seed, result.value, deps.now()));
        return earlier ? json(201, { order: publicOrder(earlier) }, cors) : null;
      };
      const first = await resent();
      if (first) return first;
      // Promo code: the API decides, whatever the cart showed.
      let promo: { code: string; amount: number } | undefined;
      if (result.value.promoCode) {
        const found: PromoCode | null = await deps.repository.getPromo(result.value.promoCode);
        const subtotal = buildOrder(result.value, deps.lookup, deps.shipping, { id: "check", now: deps.now() }).totals.subtotal;
        const problem = promoProblem(found, subtotal, deps.now());
        if (problem || !found) {
          return json(422, { error: "validation_failed", errors: { promoCode: publicProblem(problem ?? "invalid_promo") } }, cors);
        }
        promo = { code: found.code, amount: found.amount };
      }
      for (let attempt = 0; attempt < ID_ATTEMPTS; attempt++) {
        const now = deps.now();
        const order = buildOrder(result.value, deps.lookup, deps.shipping, {
          id: generateOrderId(now, attempt === 0 && seed ? seed : deps.randomBytes(8)),
          now,
          ...(promo ? { promo } : {}),
        });
        const stored = await deps.repository.insert(order);
        if (stored === "ok") {
          if (deps.notify) {
            const sent = deps.notify(order).catch((error: unknown) => deps.reportError?.(`notify_failed:${errorLabel(error)}`));
            if (deps.waitUntil) deps.waitUntil(sent);
          }
          // Only when the visitor did not turn the tags off, like the Pixel in the browser.
          if (deps.reportPurchase && isRecord(body) && body["consent"] === true) {
            const reported = deps.reportPurchase(order, browserSignal(request, origin)).catch((error: unknown) => deps.reportError?.(`purchase_report_failed:${errorLabel(error)}`));
            if (deps.waitUntil) deps.waitUntil(reported);
          }
          return json(201, { order: publicOrder(order) }, cors);
        }
        if (stored === "conflict" && attempt === 0) {
          // Both sends arrived together, and the other one was stored first.
          const twin = await resent();
          if (twin) return twin;
        }
        if (stored === "promo_used_up") {
          return json(422, { error: "validation_failed", errors: { promoCode: "promo_used_up" } }, cors);
        }
        if (stored === "out_of_stock") {
          // Nothing was stored. Tell the cart what is left so it can adjust.
          const shortages = stockShortages(result.value.items, await deps.repository.stock());
          return json(409, { error: "out_of_stock", items: shortages.map((s) => ({ id: s.id, available: s.available })) }, cors);
        }
      }
      return json(503, { error: "try_again" }, { ...cors, "Retry-After": "2" });
    } catch (error) {
      deps.reportError?.(errorLabel(error));
      return json(500, { error: "server_error" }, cors);
    }
  };
}
