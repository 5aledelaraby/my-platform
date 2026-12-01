// Cart links (owner, 2026-11-30): a link that opens the store with belts already in the cart, for the owner to send in
// a chat, an ad or a printed card, and for AI assistants helping a customer (llms.txt). The cart script reads ?add= once,
// adds what is in stock within the cart's limits, removes the parameter from the address and opens the cart. The
// cart-link tool (/ar/tools/cart-link/, ADR 0021) builds them, tagged with where they were sent so the visit and the
// order show their source in analytics and in the owner's Telegram messages.
import { LIMITS } from "@platform/commerce";
import { beltsUrl } from "../store.ts";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";

export const ADD_PARAM = "add";

export interface LinkItem { id: string; quantity: number }

/** Where a link is sent: its utm_source (GA4 and the owner's visit messages read it; lib/activity.ts). */
export const LINK_SOURCES = ["whatsapp", "instagram", "facebook", "tiktok"] as const;
export type LinkSource = (typeof LINK_SOURCES)[number];

/**
 * The belts a cart link asks for, from the value of ?add=: "id" or "id:quantity", comma-separated. Unknown ids and junk
 * are skipped, repeats are merged, and quantities stay within the cart's limits (the cart checks the stock when it adds).
 */
export function parseAddParam(value: string | null, known: (id: string) => boolean): LinkItem[] {
  if (!value) return [];
  const items: LinkItem[] = [];
  for (const part of value.split(",").slice(0, LIMITS.maxDistinctItems * 2)) {
    const m = /^([a-z0-9-]{1,60})(?::(\d{1,2}))?$/.exec(part.trim().toLowerCase());
    if (!m || !known(m[1]!)) continue;
    const quantity = Math.min(Math.max(Number(m[2] ?? 1), 1), LIMITS.maxQuantityPerItem);
    const existing = items.find((i) => i.id === m[1]);
    if (existing) existing.quantity = Math.min(existing.quantity + quantity, LIMITS.maxQuantityPerItem);
    else if (items.length < LIMITS.maxDistinctItems) items.push({ id: m[1]!, quantity });
  }
  return items;
}

/** The value of ?add= for these belts: "wide-tie-black:2,lace-white". */
export const addValue = (items: readonly LinkItem[]): string => items.map((i) => (i.quantity > 1 ? `${i.id}:${i.quantity}` : i.id)).join(",");

/**
 * The full link with these belts, tagged with where it is sent when given. It opens the first belt's own page (the cart
 * reads ?add= on every page), so a chat's link preview shows that belt's photo and name, not the belts page's general
 * photo (owner, 2026-12-01).
 */
export function cartLink(lang: Lang, items: readonly LinkItem[], source?: LinkSource): string {
  const link = `${site.url}${beltsUrl(lang, items[0]?.id)}?${ADD_PARAM}=${addValue(items)}`;
  return source ? `${link}&utm_source=${source}&utm_medium=chat&utm_campaign=cart-link` : link;
}
