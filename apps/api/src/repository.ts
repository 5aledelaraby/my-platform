import { ORDER_STATUSES } from "@platform/commerce";
import type { Order, OrderItem, OrderStatus, PaymentMethod, PromoCode, ShippingMethod } from "@platform/commerce";
import { canMovePayment, isPaypalStatus, moneyTaken, replacedBy } from "./payments.ts";
import type { PaypalStatus } from "./payments.ts";

/** "promo_used_up": the order's promo code reached its use limit (another order took the last use). */
export type InsertResult = "ok" | "conflict" | "out_of_stock" | "promo_used_up";
/** A new promo code as the admin creates it. */
export type NewPromo = Omit<PromoCode, "used" | "active">;
export interface StoredPromo extends PromoCode {
  createdAt: string;
}

/**
 * A code as the admin lists it, with what it brought (owner, 2026-12-06: one code per influencer): the orders that
 * used it and their totals in piasters, cancelled orders left out.
 */
export interface PromoListing extends StoredPromo {
  orders: number;
  sales: number;
}

const toPromo = (p: StoredPromo): PromoCode => ({
  code: p.code,
  amount: p.amount,
  minSubtotal: p.minSubtotal,
  maxUses: p.maxUses,
  used: p.used,
  expiresAt: p.expiresAt,
  active: p.active,
});
export type StatusResult = "ok" | "stale" | "not_found";

/** Customer reviews (ADR 0024): pending until the owner approves or rejects one. */
export type ReviewStatus = "pending" | "approved" | "rejected";
export interface NewReview {
  id: string;
  orderId: string;
  productId: string;
  /** 1 to 5. */
  rating: number;
  body: string;
  /** The name the customer chose to show. */
  name: string;
}
export interface StoredReview extends NewReview {
  status: ReviewStatus;
  createdAt: string;
  decidedAt: string | null;
}
/**
 * A one-time review link (ADR 0024): made by the owner for a customer who bought before the site, so her order is not in
 * this database. The review it brings is stored with order id "I-<token>".
 */
export interface ReviewInvite {
  token: string;
  /** The owner's own note on who it is for; never shown on the site. */
  label: string;
  /** The belt it is for, or null for any belt. */
  productId: string | null;
  createdAt: string;
  usedAt: string | null;
  reviewId: string | null;
}
/** "stale": the stored quantity is no longer the one the owner saw (an order took units meanwhile). */
export type StockResult = { ok: true } | { ok: false; current: number | null };

/** A PayPal order's payment (ADR 0014). Every field is null until that step happens. */
export interface PaypalState {
  /** The PayPal order made when the customer last opened PayPal. */
  orderId: string | null;
  /** Its amount in US cents. */
  usdCents: number | null;
  /** What PayPal last said about the payment (payments.ts); null while nothing is known yet. */
  status: PaypalStatus | null;
  /** PayPal's id for the payment, known as soon as there is one (also while PayPal holds it). */
  captureId: string | null;
  /** When PayPal confirmed that the money was taken. Kept when it is given back later (see status). */
  paidAt: string | null;
}

/** "unchanged": the order already has this state or a later one. "not_found": no order with that PayPal order. */
export type PaymentResult = "recorded" | "unchanged" | "not_found";

/** An order as stored, with the fields the admin page needs to change it safely. */
export interface StoredOrder extends Order {
  /** Incremented on every status change; a change must name the version it was based on. */
  version: number;
  updatedAt: string | null;
  /** Present only when paymentMethod is "paypal". */
  paypal?: PaypalState;
}

export interface OrderSummary {
  id: string;
  createdAt: string;
  status: OrderStatus;
  customerName: string;
  customerPhone: string;
  governorate: string;
  itemCount: number;
  total: number;
  shippingMethod: ShippingMethod;
  paymentMethod: PaymentMethod;
  /** True once the order is paid online (PayPal) and the money was not given back in full. */
  paid: boolean;
  /** PayPal orders only: what PayPal last said about the payment. */
  paypalStatus: PaypalStatus | null;
  version: number;
}

/** Where orders and stock live. Two implementations: in-memory (tests) and Cloudflare D1 (production). */
export interface OrderRepository {
  /**
   * Stores the order and its items and takes their units from tracked stock, all or nothing.
   * "conflict": the order id exists (retry with a new id). "out_of_stock": a tracked product would go below 0.
   */
  insert(order: Order): Promise<InsertResult>;
  /** Tracked products only: product id -> units on hand. */
  stock(): Promise<Map<string, number>>;
  /**
   * Sets a product's stock (or stops tracking it when `quantity` is null), but only if the stored value is still
   * `expected` (null = untracked). Otherwise nothing changes and the current value is returned.
   */
  setStock(productId: string, quantity: number | null, expected: number | null, now: string): Promise<StockResult>;
  /** Units taken from stock by orders that are not shipped, delivered or cancelled yet, per product. */
  reserved(): Promise<Map<string, number>>;
  /** True when the database has every table and column this code needs (migrations applied). */
  schemaReady(): Promise<boolean>;
  listOrders(options: { status?: OrderStatus; limit: number }): Promise<OrderSummary[]>;
  getOrder(id: string): Promise<StoredOrder | null>;
  /**
   * Moves the order from `from` to `to` only if it is still at `from` and `version` (another tab may have
   * changed it). Moving to "cancelled" returns the units this order took, in the same transaction, exactly once.
   * Does not check whether the move is allowed: the caller does (commerce `canTransition`).
   */
  setStatus(id: string, from: OrderStatus, to: OrderStatus, version: number, now: string, changeId: string): Promise<StatusResult>;
  /** Promo codes (ADR 0011). Codes are stored upper case. */
  getPromo(code: string): Promise<PromoCode | null>;
  listPromos(): Promise<PromoListing[]>;
  /** "exists": a code with this name was created before (codes are never reused, so old orders stay clear). */
  createPromo(promo: NewPromo, now: string): Promise<"ok" | "exists">;
  /** false when there is no such code. */
  setPromoActive(code: string, active: boolean): Promise<boolean>;
  /** "exists": this order already has a review of this belt (one each). */
  addReview(review: NewReview, now: string): Promise<"ok" | "exists">;
  /** Newest first. */
  listReviews(options: { status?: ReviewStatus; productId?: string; limit: number }): Promise<StoredReview[]>;
  /** false when there is no such review. */
  setReviewStatus(id: string, status: Exclude<ReviewStatus, "pending">, now: string): Promise<boolean>;
  createReviewInvite(invite: { token: string; label: string; productId: string | null }, now: string): Promise<void>;
  getReviewInvite(token: string): Promise<ReviewInvite | null>;
  /** Newest first. */
  listReviewInvites(limit: number): Promise<ReviewInvite[]>;
  /** Stores the review and marks the link used, together. "used": the link does not exist or was used meanwhile. */
  addInvitedReview(token: string, review: NewReview, now: string): Promise<"ok" | "used">;
  /** Piasters per US dollar for PayPal orders, set by the owner (ADR 0014); null until set. */
  usdRate(): Promise<number | null>;
  setUsdRate(rate: number, now: string): Promise<void>;
  /**
   * Records the PayPal order made for an unpaid, not cancelled PayPal order (replacing an earlier one the customer
   * did not pay). false when there is no such order, or while PayPal holds a payment for it.
   */
  setPaypalOrder(id: string, paypalOrderId: string, usdCents: number): Promise<boolean>;
  /**
   * Stores what PayPal says about the order's payment, only if `paypalOrderId` is the PayPal order recorded for it and
   * the state is newer than the stored one (payments.ts RANK). One conditional UPDATE, so of two callers with the same
   * news exactly one gets "recorded". Never changes the order's status or the stock.
   */
  recordPayment(id: string, payment: { paypalOrderId: string | null; status: PaypalStatus; captureId: string | null }, now: string): Promise<PaymentResult>;
  /**
   * PayPal orders whose payment is not settled, the longest unchecked first: PayPal holds the payment, PayPal was
   * opened and nothing is known yet, or the order was placed before `unpaidBefore` and PayPal was never opened.
   */
  openPayments(options: { unpaidBefore: string; limit: number }): Promise<string[]>;
  /** Notes that the hourly check looked at the order. */
  touchPayment(id: string, now: string): Promise<void>;
  /** Our order id for a PayPal order or payment id, or null. */
  findByPaypal(ids: { paypalOrderId: string | null; captureId: string | null }): Promise<string | null>;
}

/** Paid, and the money was not given back in full. */
const isPaid = (paidAt: string | null | undefined, status: PaypalStatus | null): boolean => !!paidAt && status !== "REFUNDED" && status !== "REVERSED";

// ---------------------------------------------------------------------------------------------
// In memory (tests)

interface MemoryState {
  orders: Map<string, StoredOrder>;
  settings: Map<string, string>;
  promos: Map<string, StoredPromo>;
  reviews: Map<string, StoredReview>;
  invites: Map<string, ReviewInvite>;
  inventory: Map<string, number>;
  /** order id -> product ids whose units were taken from stock. */
  taken: Map<string, Set<string>>;
  /** order id -> when the hourly payment check last looked at it. */
  paymentChecks: Map<string, string>;
}

export function memoryRepository(initialStock: Record<string, number> = {}): OrderRepository & MemoryState {
  const state: MemoryState = {
    orders: new Map(),
    settings: new Map(),
    promos: new Map(),
    reviews: new Map(),
    invites: new Map(),
    inventory: new Map(Object.entries(initialStock)),
    taken: new Map(),
    paymentChecks: new Map(),
  };
  const summary = (o: StoredOrder): OrderSummary => ({
    id: o.id,
    createdAt: o.createdAt,
    status: o.status,
    customerName: o.customer.name,
    customerPhone: o.customer.phone,
    governorate: o.customer.governorate,
    itemCount: o.totals.itemCount,
    total: o.totals.total,
    shippingMethod: o.shippingMethod,
    paymentMethod: o.paymentMethod,
    paid: isPaid(o.paypal?.paidAt, o.paypal?.status ?? null),
    paypalStatus: o.paypal?.status ?? null,
    version: o.version,
  });
  return {
    ...state,
    insert(order) {
      if (state.orders.has(order.id)) return Promise.resolve("conflict");
      for (const item of order.items) {
        const onHand = state.inventory.get(item.productId);
        if (onHand !== undefined && onHand < item.quantity) return Promise.resolve("out_of_stock");
      }
      const promo = order.promoCode ? state.promos.get(order.promoCode) : undefined;
      if (promo && promo.maxUses !== null && promo.used >= promo.maxUses) return Promise.resolve("promo_used_up");
      if (promo) promo.used += 1;
      const taken = new Set<string>();
      for (const item of order.items) {
        const onHand = state.inventory.get(item.productId);
        if (onHand !== undefined) {
          state.inventory.set(item.productId, onHand - item.quantity);
          taken.add(item.productId);
        }
      }
      state.taken.set(order.id, taken);
      state.orders.set(order.id, {
        ...structuredClone(order),
        version: 0,
        updatedAt: order.createdAt,
        ...(order.paymentMethod === "paypal" ? { paypal: { orderId: null, usdCents: null, status: null, captureId: null, paidAt: null } } : {}),
      });
      return Promise.resolve("ok");
    },
    stock: () => Promise.resolve(new Map(state.inventory)),
    setStock(productId, quantity, expected) {
      const current = state.inventory.get(productId) ?? null;
      if (current !== expected) return Promise.resolve({ ok: false, current });
      if (quantity === null) state.inventory.delete(productId);
      else state.inventory.set(productId, quantity);
      return Promise.resolve({ ok: true });
    },
    reserved() {
      const out = new Map<string, number>();
      for (const o of state.orders.values()) {
        if (o.status !== "new" && o.status !== "confirmed") continue;
        for (const i of o.items) {
          if (state.taken.get(o.id)?.has(i.productId)) out.set(i.productId, (out.get(i.productId) ?? 0) + i.quantity);
        }
      }
      return Promise.resolve(out);
    },
    schemaReady: () => Promise.resolve(true),
    listOrders({ status, limit }) {
      const list = [...state.orders.values()]
        .filter((o) => status === undefined || o.status === status)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit)
        .map(summary);
      return Promise.resolve(list);
    },
    getOrder: (id) => Promise.resolve(state.orders.has(id) ? structuredClone(state.orders.get(id)!) : null),
    setStatus(id, from, to, version, now) {
      const o = state.orders.get(id);
      if (!o) return Promise.resolve("not_found");
      if (o.version !== version || o.status !== from) return Promise.resolve("stale");
      if (to === "cancelled" && o.status !== "cancelled") {
        for (const item of o.items) {
          const onHand = state.inventory.get(item.productId);
          if (state.taken.get(id)?.has(item.productId) && onHand !== undefined) {
            state.inventory.set(item.productId, onHand + item.quantity);
          }
        }
      }
      state.orders.set(id, { ...o, status: to, version: o.version + 1, updatedAt: now });
      return Promise.resolve("ok");
    },
    getPromo(code) {
      const p = state.promos.get(code);
      return Promise.resolve(p ? toPromo(p) : null);
    },
    listPromos: () => {
      const kept = [...state.orders.values()].filter((o) => o.status !== "cancelled");
      return Promise.resolve(
        [...state.promos.values()]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((p) => {
            const used = kept.filter((o) => o.promoCode === p.code);
            return { ...p, orders: used.length, sales: used.reduce((n, o) => n + o.totals.total, 0) };
          }),
      );
    },
    createPromo(promo, now) {
      if (state.promos.has(promo.code)) return Promise.resolve("exists");
      state.promos.set(promo.code, { ...promo, used: 0, active: true, createdAt: now });
      return Promise.resolve("ok");
    },
    setPromoActive(code, active) {
      const p = state.promos.get(code);
      if (!p) return Promise.resolve(false);
      p.active = active;
      return Promise.resolve(true);
    },
    addReview(review, now) {
      const taken = [...state.reviews.values()].some((r) => r.orderId === review.orderId && r.productId === review.productId);
      if (taken) return Promise.resolve("exists");
      state.reviews.set(review.id, { ...review, status: "pending", createdAt: now, decidedAt: null });
      return Promise.resolve("ok");
    },
    listReviews({ status, productId, limit }) {
      const list = [...state.reviews.values()]
        .filter((r) => (!status || r.status === status) && (!productId || r.productId === productId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit)
        .map((r) => ({ ...r }));
      return Promise.resolve(list);
    },
    setReviewStatus(id, status, now) {
      const r = state.reviews.get(id);
      if (!r) return Promise.resolve(false);
      r.status = status;
      r.decidedAt = now;
      return Promise.resolve(true);
    },
    createReviewInvite(invite, now) {
      state.invites.set(invite.token, { ...invite, createdAt: now, usedAt: null, reviewId: null });
      return Promise.resolve();
    },
    getReviewInvite(token) {
      const i = state.invites.get(token);
      return Promise.resolve(i ? { ...i } : null);
    },
    listReviewInvites(limit) {
      return Promise.resolve([...state.invites.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map((i) => ({ ...i })));
    },
    addInvitedReview(token, review, now) {
      const invite = state.invites.get(token);
      if (!invite || invite.usedAt) return Promise.resolve("used");
      state.reviews.set(review.id, { ...review, status: "pending", createdAt: now, decidedAt: null });
      invite.usedAt = now;
      invite.reviewId = review.id;
      return Promise.resolve("ok");
    },
    usdRate() {
      const v = state.settings.get(USD_RATE_KEY);
      return Promise.resolve(v === undefined ? null : Number(v));
    },
    setUsdRate(rate) {
      state.settings.set(USD_RATE_KEY, String(rate));
      return Promise.resolve();
    },
    setPaypalOrder(id, paypalOrderId, usdCents) {
      const o = state.orders.get(id);
      if (!o?.paypal || o.paypal.paidAt || o.paypal.status === "PENDING" || o.status === "cancelled") return Promise.resolve(false);
      o.paypal = { orderId: paypalOrderId, usdCents, status: null, captureId: null, paidAt: null };
      return Promise.resolve(true);
    },
    recordPayment(id, { paypalOrderId, status, captureId }, now) {
      const o = state.orders.get(id);
      if (!o?.paypal || o.paypal.orderId !== paypalOrderId) return Promise.resolve("not_found");
      if (!canMovePayment(o.paypal.status, status)) return Promise.resolve("unchanged");
      o.paypal = { ...o.paypal, status, captureId: captureId ?? o.paypal.captureId, paidAt: o.paypal.paidAt ?? (moneyTaken(status) ? now : null) };
      return Promise.resolve("recorded");
    },
    openPayments({ unpaidBefore, limit }) {
      const checked = (id: string) => state.paymentChecks.get(id) ?? "";
      const ids = [...state.orders.values()]
        .filter((o) => {
          const p = o.paypal;
          if (!p || p.paidAt) return false;
          return p.status === "PENDING" || (p.status === null && (p.orderId !== null || (o.createdAt < unpaidBefore && o.totals.total > 0)));
        })
        .sort((a, b) => checked(a.id).localeCompare(checked(b.id)) || a.createdAt.localeCompare(b.createdAt))
        .slice(0, limit)
        .map((o) => o.id);
      return Promise.resolve(ids);
    },
    touchPayment(id, now) {
      state.paymentChecks.set(id, now);
      return Promise.resolve();
    },
    findByPaypal({ paypalOrderId, captureId }) {
      const found = [...state.orders.values()].find(
        (o) => (paypalOrderId !== null && o.paypal?.orderId === paypalOrderId) || (captureId !== null && o.paypal?.captureId === captureId),
      );
      return Promise.resolve(found?.id ?? null);
    },
  };
}

/** The settings row holding piasters per US dollar. */
const USD_RATE_KEY = "usd_rate";

// ---------------------------------------------------------------------------------------------
// Cloudflare D1

/** The slice of the Cloudflare D1 API this app uses. Keeps the app free of Workers type packages. */
export interface D1Result<T = Record<string, unknown>> {
  results?: T[];
  meta?: { changes?: number };
}
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
}
export interface D1Like {
  prepare(sql: string): D1Statement;
  /** D1 runs a batch as a single transaction: any failing statement rolls back the whole batch. */
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}

const INSERT_ORDER = `INSERT INTO orders (
  id, created_at, status, customer_name, customer_phone, governorate, address, notes,
  shipping_method, payment_method, item_count, subtotal, discount, net, shipping, total, version, updated_at, promo_code, pickup, paypal
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`;

// The orders table's shipping_method CHECK predates pickup (migration 0005): a pickup order is stored as
// shipping_method 'standard' with pickup = 1, and read back as "pickup".
const dbShipping = (m: ShippingMethod): string => (m === "pickup" ? "standard" : m);
const appShipping = (method: string, pickup: number | null | undefined): ShippingMethod =>
  pickup === 1 ? "pickup" : (method as ShippingMethod);
// Likewise payment_method's CHECK predates PayPal (migration 0006): a PayPal order is stored as 'instapay' (paid in
// advance, never cash on delivery) with paypal = 1, and read back as "paypal".
const dbPayment = (m: PaymentMethod): string => (m === "paypal" ? "instapay" : m);
const appPayment = (method: string, paypal: number | null | undefined): PaymentMethod =>
  paypal === 1 ? "paypal" : (method as PaymentMethod);

// One use of the order's promo code, in the same batch. Past the limit, CHECK promo_not_overused fails the order.
const USE_PROMO = `UPDATE promo_codes SET used = used + 1 WHERE code = ?`;

// stock_taken records whether the product was tracked at this moment, so a cancellation returns exactly that.
const INSERT_ITEM = `INSERT INTO order_items (order_id, product_id, name, unit_price, quantity, line_total, stock_taken)
VALUES (?, ?, ?, ?, ?, ?, EXISTS (SELECT 1 FROM inventory WHERE product_id = ?))`;

// No row (untracked product) -> no change. Below zero -> CHECK stock_not_negative fails the whole batch.
const TAKE_STOCK = `UPDATE inventory SET quantity = quantity - ?, updated_at = ? WHERE product_id = ?`;

const SET_STATUS = `UPDATE orders SET status = ?, version = version + 1, updated_at = ?, change_id = ?
WHERE id = ? AND version = ? AND status = ?`;

// Runs in the same batch right after SET_STATUS. The change_id match means: only the request that really
// cancelled the order returns its units (a stale second cancel changes nothing, so it returns nothing).
const RETURN_STOCK = `UPDATE inventory
SET quantity = quantity + (
  SELECT oi.quantity FROM order_items oi
  WHERE oi.order_id = ? AND oi.product_id = inventory.product_id AND oi.stock_taken = 1
), updated_at = ?
WHERE product_id IN (SELECT product_id FROM order_items WHERE order_id = ? AND stock_taken = 1)
AND EXISTS (SELECT 1 FROM orders WHERE id = ? AND change_id = ? AND status = 'cancelled')`;

/** SQLite's message for a duplicate orders.id (D1 wraps it, e.g. "D1_ERROR: ...: SQLITE_CONSTRAINT"). */
const ORDER_ID_COLLISION = /UNIQUE constraint failed: orders\.id\b/;
/** The named CHECK on inventory.quantity. */
const OUT_OF_STOCK = /CHECK constraint failed: stock_not_negative\b/;
/** The named CHECK on promo_codes.used. */
const PROMO_USED_UP = /CHECK constraint failed: promo_not_overused\b/;

function errorText(error: unknown): string {
  if (!(error instanceof Error)) return "";
  // Some D1 versions put the SQLite text on `cause` rather than on the message.
  const cause = (error as { cause?: unknown }).cause;
  return `${error.message} ${cause instanceof Error ? cause.message : ""}`;
}

interface OrderRow {
  id: string;
  created_at: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  governorate: string;
  address: string;
  notes: string | null;
  shipping_method: string;
  payment_method: string;
  item_count: number;
  subtotal: number;
  discount: number;
  net: number;
  shipping: number;
  total: number;
  version: number;
  updated_at: string | null;
  promo_code: string | null;
  pickup?: number | null;
  paypal?: number | null;
  paypal_order_id?: string | null;
  paypal_usd_cents?: number | null;
  paypal_capture_id?: string | null;
  paid_at?: string | null;
  paypal_status?: string | null;
}

interface PromoRow {
  code: string;
  amount: number;
  min_subtotal: number;
  max_uses: number | null;
  used: number;
  expires_at: string | null;
  active: number;
  created_at: string;
}

interface ReviewRow {
  id: string;
  order_id: string;
  product_id: string;
  rating: number;
  body: string;
  name: string;
  status: ReviewStatus;
  created_at: string;
  decided_at: string | null;
}

interface InviteRow {
  token: string;
  label: string;
  product_id: string | null;
  created_at: string;
  used_at: string | null;
  review_id: string | null;
}

const inviteFromRow = (r: InviteRow): ReviewInvite => ({
  token: r.token,
  label: r.label,
  productId: r.product_id,
  createdAt: r.created_at,
  usedAt: r.used_at,
  reviewId: r.review_id,
});

const reviewFromRow = (r: ReviewRow): StoredReview => ({
  id: r.id,
  orderId: r.order_id,
  productId: r.product_id,
  rating: r.rating,
  body: r.body,
  name: r.name,
  status: r.status,
  createdAt: r.created_at,
  decidedAt: r.decided_at,
});

const promoFromRow = (r: PromoRow): StoredPromo => ({
  code: r.code,
  amount: r.amount,
  minSubtotal: r.min_subtotal,
  maxUses: r.max_uses,
  used: r.used,
  expiresAt: r.expires_at,
  active: r.active === 1,
  createdAt: r.created_at,
});

interface ItemRow {
  product_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

/** The payment's state. Orders paid before migration 0009 have only paid_at. */
const paypalStatus = (r: Pick<OrderRow, "paypal_status" | "paid_at">): PaypalStatus | null =>
  isPaypalStatus(r.paypal_status) ? r.paypal_status : r.paid_at ? "COMPLETED" : null;

const asStatus = (v: string): OrderStatus => ((ORDER_STATUSES as readonly string[]).includes(v) ? (v as OrderStatus) : "new");

export function d1Repository(db: D1Like): OrderRepository {
  return {
    async insert(order) {
      const t = order.totals;
      const statements = [
        db
          .prepare(INSERT_ORDER)
          .bind(
            order.id, order.createdAt, order.status,
            order.customer.name, order.customer.phone, order.customer.governorate, order.customer.address,
            order.customer.notes ?? null,
            dbShipping(order.shippingMethod), dbPayment(order.paymentMethod),
            t.itemCount, t.subtotal, t.discount, t.net, t.shipping, t.total,
            order.createdAt, order.promoCode ?? null, order.shippingMethod === "pickup" ? 1 : 0,
            order.paymentMethod === "paypal" ? 1 : 0,
          ),
        ...order.items.map((i) =>
          db.prepare(INSERT_ITEM).bind(order.id, i.productId, i.name, i.unitPrice, i.quantity, i.lineTotal, i.productId),
        ),
        ...order.items.map((i) => db.prepare(TAKE_STOCK).bind(i.quantity, order.createdAt, i.productId)),
        ...(order.promoCode ? [db.prepare(USE_PROMO).bind(order.promoCode)] : []),
      ];
      try {
        await db.batch(statements);
        return "ok";
      } catch (error) {
        // Only a duplicate order id is a retryable collision, and only the stock CHECK means "sold out".
        // Any other failure (another CHECK, FOREIGN KEY, NOT NULL, a duplicate item row) is a real error.
        const text = errorText(error);
        if (ORDER_ID_COLLISION.test(text)) return "conflict";
        if (OUT_OF_STOCK.test(text)) return "out_of_stock";
        if (PROMO_USED_UP.test(text)) return "promo_used_up";
        throw error;
      }
    },

    async stock() {
      const { results = [] } = await db.prepare("SELECT product_id, quantity FROM inventory").all<{ product_id: string; quantity: number }>();
      return new Map(results.map((r) => [r.product_id, r.quantity]));
    },

    async setStock(productId, quantity, expected, now) {
      // Compare-and-set: change the row only if the stored value is still the one the owner saw (`expected`).
      const current = async () =>
        (await db.prepare("SELECT quantity FROM inventory WHERE product_id = ?").bind(productId).first<{ quantity: number }>())?.quantity ?? null;
      if (expected === null && quantity === null) {
        const stored = await current();
        return stored === null ? { ok: true } : { ok: false, current: stored };
      }
      const stmt =
        expected === null
          ? db.prepare("INSERT INTO inventory (product_id, quantity, updated_at) VALUES (?, ?, ?) ON CONFLICT (product_id) DO NOTHING").bind(productId, quantity, now)
          : quantity === null
            ? db.prepare("DELETE FROM inventory WHERE product_id = ? AND quantity = ?").bind(productId, expected)
            : db.prepare("UPDATE inventory SET quantity = ?, updated_at = ? WHERE product_id = ? AND quantity = ?").bind(quantity, now, productId, expected);
      const result = await stmt.run();
      if ((result.meta?.changes ?? 0) === 1) return { ok: true };
      return { ok: false, current: await current() };
    },

    async reserved() {
      const { results = [] } = await db
        .prepare(
          `SELECT oi.product_id AS product_id, SUM(oi.quantity) AS units FROM order_items oi JOIN orders o ON o.id = oi.order_id
WHERE oi.stock_taken = 1 AND o.status IN ('new', 'confirmed') GROUP BY oi.product_id`,
        )
        .all<{ product_id: string; units: number }>();
      return new Map(results.map((r) => [r.product_id, Number(r.units)]));
    },

    async schemaReady() {
      try {
        await db.batch([
          db.prepare("SELECT version, updated_at, change_id FROM orders LIMIT 0"),
          db.prepare("SELECT stock_taken FROM order_items LIMIT 0"),
          db.prepare("SELECT product_id, quantity, updated_at FROM inventory LIMIT 0"),
          db.prepare("SELECT promo_code FROM orders LIMIT 0"),
          db.prepare("SELECT pickup FROM orders LIMIT 0"),
          db.prepare("SELECT paypal, paypal_order_id, paypal_usd_cents, paypal_capture_id, paid_at, paypal_status, paypal_checked_at FROM orders LIMIT 0"),
          db.prepare("SELECT id, order_id, product_id, rating, body, name, status, created_at, decided_at FROM reviews LIMIT 0"),
          db.prepare("SELECT token, label, product_id, created_at, used_at, review_id FROM review_invites LIMIT 0"),
          db.prepare("SELECT key, value, updated_at FROM settings LIMIT 0"),
          db.prepare("SELECT code, amount, min_subtotal, max_uses, used, expires_at, active, created_at FROM promo_codes LIMIT 0"),
        ]);
        return true;
      } catch {
        return false;
      }
    },

    async listOrders({ status, limit }) {
      const sql = `SELECT id, created_at, status, customer_name, customer_phone, governorate, item_count, total,
shipping_method, payment_method, version, pickup, paypal, paid_at, paypal_status FROM orders ${status ? "WHERE status = ?" : ""} ORDER BY created_at DESC LIMIT ?`;
      const stmt = status ? db.prepare(sql).bind(status, limit) : db.prepare(sql).bind(limit);
      const { results = [] } = await stmt.all<OrderRow>();
      return results.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        status: asStatus(r.status),
        customerName: r.customer_name,
        customerPhone: r.customer_phone,
        governorate: r.governorate,
        itemCount: r.item_count,
        total: r.total,
        shippingMethod: appShipping(r.shipping_method, r.pickup),
        paymentMethod: appPayment(r.payment_method, r.paypal),
        paid: isPaid(r.paid_at, paypalStatus(r)),
        paypalStatus: r.paypal === 1 ? paypalStatus(r) : null,
        version: r.version,
      }));
    },

    async getOrder(id) {
      const row = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first<OrderRow>();
      if (!row) return null;
      const { results = [] } = await db
        .prepare("SELECT product_id, name, unit_price, quantity, line_total FROM order_items WHERE order_id = ? ORDER BY rowid")
        .bind(id)
        .all<ItemRow>();
      const items: OrderItem[] = results.map((i) => ({
        productId: i.product_id,
        name: i.name,
        unitPrice: i.unit_price,
        quantity: i.quantity,
        lineTotal: i.line_total,
      }));
      return {
        id: row.id,
        createdAt: row.created_at,
        status: asStatus(row.status),
        customer: {
          name: row.customer_name,
          phone: row.customer_phone,
          governorate: row.governorate,
          address: row.address,
          ...(row.notes ? { notes: row.notes } : {}),
        },
        items,
        shippingMethod: appShipping(row.shipping_method, row.pickup),
        paymentMethod: appPayment(row.payment_method, row.paypal),
        ...(row.promo_code ? { promoCode: row.promo_code } : {}),
        totals: {
          itemCount: row.item_count,
          subtotal: row.subtotal,
          discount: row.discount,
          net: row.net,
          shipping: row.shipping,
          total: row.total,
        },
        version: row.version,
        updatedAt: row.updated_at,
        ...(row.paypal === 1
          ? {
              paypal: {
                orderId: row.paypal_order_id ?? null,
                usdCents: row.paypal_usd_cents ?? null,
                status: paypalStatus(row),
                captureId: row.paypal_capture_id ?? null,
                paidAt: row.paid_at ?? null,
              },
            }
          : {}),
      };
    },

    async setStatus(id, from, to, version, now, changeId) {
      const statements = [db.prepare(SET_STATUS).bind(to, now, changeId, id, version, from)];
      if (to === "cancelled") statements.push(db.prepare(RETURN_STOCK).bind(id, now, id, id, changeId));
      const results = await db.batch(statements);
      if ((results[0]?.meta?.changes ?? 0) === 1) return "ok";
      const exists = await db.prepare("SELECT 1 AS found FROM orders WHERE id = ?").bind(id).first();
      return exists ? "stale" : "not_found";
    },

    async getPromo(code) {
      const row = await db.prepare("SELECT * FROM promo_codes WHERE code = ?").bind(code).first<PromoRow>();
      return row ? toPromo(promoFromRow(row)) : null;
    },

    async listPromos() {
      const { results = [] } = await db
        .prepare(
          "SELECT p.*, COUNT(o.id) AS orders, COALESCE(SUM(o.total), 0) AS sales FROM promo_codes p LEFT JOIN orders o ON o.promo_code = p.code AND o.status <> 'cancelled' GROUP BY p.code ORDER BY p.created_at DESC LIMIT 1000",
        )
        .all<PromoRow & { orders: number; sales: number }>();
      return results.map((r) => ({ ...promoFromRow(r), orders: r.orders, sales: r.sales }));
    },

    async createPromo(promo, now) {
      const result = await db
        .prepare(
          "INSERT INTO promo_codes (code, amount, min_subtotal, max_uses, used, expires_at, active, created_at) VALUES (?, ?, ?, ?, 0, ?, 1, ?) ON CONFLICT (code) DO NOTHING",
        )
        .bind(promo.code, promo.amount, promo.minSubtotal, promo.maxUses, promo.expiresAt, now)
        .run();
      return (result.meta?.changes ?? 0) === 1 ? "ok" : "exists";
    },

    async setPromoActive(code, active) {
      const result = await db.prepare("UPDATE promo_codes SET active = ? WHERE code = ?").bind(active ? 1 : 0, code).run();
      return (result.meta?.changes ?? 0) === 1;
    },

    async addReview(review, now) {
      const result = await db
        .prepare(
          "INSERT INTO reviews (id, order_id, product_id, rating, body, name, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?) ON CONFLICT (order_id, product_id) DO NOTHING",
        )
        .bind(review.id, review.orderId, review.productId, review.rating, review.body, review.name, now)
        .run();
      return (result.meta?.changes ?? 0) === 1 ? "ok" : "exists";
    },

    async listReviews({ status, productId, limit }) {
      const where = [status ? "status = ?" : "", productId ? "product_id = ?" : ""].filter(Boolean);
      const binds = [...(status ? [status] : []), ...(productId ? [productId] : []), limit];
      const { results = [] } = await db
        .prepare(`SELECT * FROM reviews${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC LIMIT ?`)
        .bind(...binds)
        .all<ReviewRow>();
      return results.map(reviewFromRow);
    },

    async setReviewStatus(id, status, now) {
      const result = await db.prepare("UPDATE reviews SET status = ?, decided_at = ? WHERE id = ?").bind(status, now, id).run();
      return (result.meta?.changes ?? 0) === 1;
    },

    async createReviewInvite(invite, now) {
      await db
        .prepare("INSERT INTO review_invites (token, label, product_id, created_at) VALUES (?, ?, ?, ?)")
        .bind(invite.token, invite.label, invite.productId, now)
        .run();
    },

    async getReviewInvite(token) {
      const row = await db.prepare("SELECT * FROM review_invites WHERE token = ?").bind(token).first<InviteRow>();
      return row ? inviteFromRow(row) : null;
    },

    async listReviewInvites(limit) {
      const { results = [] } = await db.prepare("SELECT * FROM review_invites ORDER BY created_at DESC LIMIT ?").bind(limit).all<InviteRow>();
      return results.map(inviteFromRow);
    },

    async addInvitedReview(token, review, now) {
      // One transaction: the review goes in only while the link is unused, and the link is marked used only when it did.
      const [inserted] = await db.batch([
        db
          .prepare(
            "INSERT INTO reviews (id, order_id, product_id, rating, body, name, status, created_at) SELECT ?, ?, ?, ?, ?, ?, 'pending', ? WHERE EXISTS (SELECT 1 FROM review_invites WHERE token = ? AND used_at IS NULL)",
          )
          .bind(review.id, review.orderId, review.productId, review.rating, review.body, review.name, now, token),
        db
          .prepare("UPDATE review_invites SET used_at = ?, review_id = ? WHERE token = ? AND used_at IS NULL AND EXISTS (SELECT 1 FROM reviews WHERE id = ?)")
          .bind(now, review.id, token, review.id),
      ]);
      return (inserted?.meta?.changes ?? 0) === 1 ? "ok" : "used";
    },

    async usdRate() {
      const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(USD_RATE_KEY).first<{ value: string }>();
      const rate = row ? Number(row.value) : NaN;
      return Number.isSafeInteger(rate) && rate > 0 ? rate : null;
    },

    async setUsdRate(rate, now) {
      await db
        .prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
        .bind(USD_RATE_KEY, String(rate), now)
        .run();
    },

    async setPaypalOrder(id, paypalOrderId, usdCents) {
      const result = await db
        .prepare(
          `UPDATE orders SET paypal_order_id = ?, paypal_usd_cents = ?, paypal_status = NULL, paypal_capture_id = NULL, paypal_checked_at = NULL
WHERE id = ? AND paypal = 1 AND paid_at IS NULL AND status <> 'cancelled' AND (paypal_status IS NULL OR paypal_status <> 'PENDING')`,
        )
        .bind(paypalOrderId, usdCents, id)
        .run();
      return (result.meta?.changes ?? 0) === 1;
    },

    async recordPayment(id, { paypalOrderId, status, captureId }, now) {
      const replaced = replacedBy(status);
      // An order paid before migration 0009 has paid_at and no status: it counts as COMPLETED.
      const result = await db
        .prepare(
          `UPDATE orders SET paypal_status = ?, paypal_capture_id = COALESCE(?, paypal_capture_id), paid_at = COALESCE(paid_at, ?)
WHERE id = ? AND paypal = 1 AND paypal_order_id IS ?
AND COALESCE(paypal_status, CASE WHEN paid_at IS NULL THEN '' ELSE 'COMPLETED' END) IN ('', ${replaced.map(() => "?").join(", ") || "''"})`,
        )
        .bind(status, captureId, moneyTaken(status) ? now : null, id, paypalOrderId, ...replaced)
        .run();
      if ((result.meta?.changes ?? 0) === 1) return "recorded";
      const row = await db.prepare("SELECT 1 AS found FROM orders WHERE id = ? AND paypal = 1 AND paypal_order_id IS ?").bind(id, paypalOrderId).first();
      return row ? "unchanged" : "not_found";
    },

    async openPayments({ unpaidBefore, limit }) {
      const { results = [] } = await db
        .prepare(
          `SELECT id FROM orders WHERE paypal = 1 AND paid_at IS NULL
AND (paypal_status = 'PENDING' OR (paypal_status IS NULL AND (paypal_order_id IS NOT NULL OR (created_at < ? AND total > 0))))
ORDER BY COALESCE(paypal_checked_at, ''), created_at LIMIT ?`,
        )
        .bind(unpaidBefore, limit)
        .all<{ id: string }>();
      return results.map((r) => r.id);
    },

    async touchPayment(id, now) {
      await db.prepare("UPDATE orders SET paypal_checked_at = ? WHERE id = ?").bind(now, id).run();
    },

    async findByPaypal({ paypalOrderId, captureId }) {
      // NULL never equals anything, so a missing id matches no order.
      const row = await db.prepare("SELECT id FROM orders WHERE paypal = 1 AND (paypal_order_id = ? OR paypal_capture_id = ?) LIMIT 1").bind(paypalOrderId, captureId).first<{ id: string }>();
      return row?.id ?? null;
    },
  };
}
