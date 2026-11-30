// Cart links (owner, 2026-11-30): a link that opens the store with belts already in the cart, so an AI assistant,
// a WhatsApp chat or an ad can send a customer straight to her order. `?add=id` or `?add=id:2,other-id` on any store
// page; the cart script reads it once, adds the belts (within the order limits and the stock it knows), removes it
// from the address and opens the cart. Nothing is ordered until she confirms the order herself.
import { LIMITS } from "@platform/commerce";
import { beltsUrl } from "../store.ts";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";

export const ADD_PARAM = "add";

export interface LinkItem { id: string; quantity: number }

/** Reads `?add=`: belt ids with an optional quantity, at most the order limits; anything else is ignored. */
export function parseAddParam(value: string | null, known: (id: string) => boolean): LinkItem[] {
  if (!value) return [];
  const items: LinkItem[] = [];
  for (const part of value.split(",").slice(0, LIMITS.maxDistinctItems * 2)) {
    const m = /^([a-z0-9-]{1,60})(?::(\d{1,2}))?$/.exec(part.trim().toLowerCase());
    if (!m || !known(m[1]!)) continue;
    const quantity = Math.min(Math.max(Number(m[2] ?? 1), 1), LIMITS.maxTotalQuantity);
    const existing = items.find((i) => i.id === m[1]);
    if (existing) existing.quantity = Math.min(existing.quantity + quantity, LIMITS.maxTotalQuantity);
    else if (items.length < LIMITS.maxDistinctItems) items.push({ id: m[1]!, quantity });
  }
  return items;
}

/** The link that opens the belts page with these belts in the cart. */
export function cartLink(lang: Lang, items: readonly LinkItem[]): string {
  const value = items.map((i) => (i.quantity > 1 ? `${i.id}:${i.quantity}` : i.id)).join(",");
  return `${site.url}${beltsUrl(lang)}?${ADD_PARAM}=${value}`;
}
