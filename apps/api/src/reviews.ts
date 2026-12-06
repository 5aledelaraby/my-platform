// Verified customer reviews (ADR 0024, owner 2026-12-06): a customer who received her order reviews a belt from it,
// proving the order with its number and the phone it was placed with. Nothing is shown on the site until the owner
// approves it in the admin. The admin and the Telegram message suggest rejecting only abuse, adverts or personal data,
// not a review for being negative (hiding bad reviews misleads buyers, and Google's review rules forbid it); the
// decision stays the owner's. No review is ever written, edited or invented by the store.
import { normalizeEgyptianMobile } from "@platform/commerce";
import type { Order } from "@platform/commerce";
import type { NewReview, ReviewInvite, StoredReview } from "./repository.ts";

export const REVIEW_BODY = { min: 10, max: 600 } as const;
export const REVIEW_NAME = { min: 2, max: 40 } as const;
const ORDER_ID = /^[A-Z0-9-]{4,40}$/;
/** A one-time review link's token: 24 lower-case hex characters (12 random bytes). */
export const INVITE_TOKEN = /^[a-f0-9]{24}$/;
const PRODUCT_ID = /^[a-z0-9-]{1,60}$/;

export interface ReviewInput {
  /** A one-time review link's token (a customer who bought before the site), or null for a review proved by order and phone. */
  invite: string | null;
  orderId: string;
  phone: string;
  productId: string;
  rating: number;
  body: string;
  name: string;
}

/** Collapses whitespace and strips control characters; the text is shown as text, never as HTML. */
const clean = (v: unknown): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : "";

export function parseReview(body: Record<string, unknown>): { ok: true; value: ReviewInput } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const rawInvite = clean(body["invite"]).toLowerCase();
  const invite = rawInvite === "" ? null : rawInvite;
  let orderId = "";
  let phone: string | null = "";
  if (invite !== null) {
    if (!INVITE_TOKEN.test(invite)) errors["invite"] = "invalid";
  } else {
    orderId = clean(body["orderId"]).toUpperCase();
    if (!ORDER_ID.test(orderId)) errors["orderId"] = "invalid";
    phone = typeof body["phone"] === "string" ? normalizeEgyptianMobile(body["phone"]) : null;
    if (!phone) errors["phone"] = "invalid";
  }
  const productId = clean(body["productId"]);
  if (!PRODUCT_ID.test(productId)) errors["productId"] = "invalid";
  const rating = body["rating"];
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) errors["rating"] = "invalid";
  const text = clean(body["body"]);
  if ([...text].length < REVIEW_BODY.min || [...text].length > REVIEW_BODY.max) errors["body"] = "length";
  const name = clean(body["name"]).replace(/\n/g, " ");
  if ([...name].length < REVIEW_NAME.min || [...name].length > REVIEW_NAME.max) errors["name"] = "length";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { invite, orderId, phone: phone ?? "", productId, rating: rating as number, body: text, name } };
}

/**
 * Whether this order lets this phone review this belt: the order exists, was delivered, was placed with this phone,
 * and has the belt. One answer for every failure, so the form cannot be used to test which phone placed an order.
 */
export function canReview(order: Order | null, status: string | undefined, input: ReviewInput): "ok" | "order_not_found" | "not_in_order" {
  if (!order || status !== "delivered" || normalizeEgyptianMobile(order.customer.phone) !== input.phone) return "order_not_found";
  return order.items.some((i) => i.productId === input.productId) ? "ok" : "not_in_order";
}

/**
 * Whether this one-time link lets its holder review this belt: it exists, is unused, and is for this belt or any belt.
 * A missing link and a used one get the same answer.
 */
export function canReviewByInvite(invite: ReviewInvite | null, productId: string): "ok" | "invite_not_found" | "not_in_invite" {
  if (!invite || invite.usedAt) return "invite_not_found";
  return invite.productId === null || invite.productId === productId ? "ok" : "not_in_invite";
}

export interface PublicReview {
  name: string;
  rating: number;
  body: string;
  /** YYYY-MM-DD. */
  date: string;
}

/** What the site shows for a belt: approved reviews only, newest first, with their count and average. */
export function publicReviews(list: readonly StoredReview[], shown = 20): { count: number; average: number; reviews: PublicReview[] } {
  const approved = list.filter((r) => r.status === "approved");
  const count = approved.length;
  const average = count ? Math.round((approved.reduce((n, r) => n + r.rating, 0) / count) * 10) / 10 : 0;
  return {
    count,
    average,
    reviews: approved.slice(0, shown).map((r) => ({ name: r.name, rating: r.rating, body: r.body, date: r.createdAt.slice(0, 10) })),
  };
}

const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

/** The owner's Telegram message for a new review, waiting for his decision. */
export function formatReviewMessage(r: NewReview, productName: string, via?: string): string {
  return [
    `⭐ تقييم جديد مستني موافقتك`,
    `${productName} · ${stars(r.rating)} (${r.rating}/5)`,
    `من: ${r.name} · ${via ?? `الطلب ${r.orderId}`}`,
    "",
    r.body.length > 600 ? `${r.body.slice(0, 600)}…` : r.body,
    "",
    "وافق عليه أو ارفضه من لوحة الإدارة، تبويب «التقييمات». ارفض بس الكلام المسيء أو الإعلانات أو البيانات الشخصية، مش التقييم السلبي.",
  ].join("\n");
}
