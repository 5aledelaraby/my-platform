# ADR 0023: Growth changes to the site's rules

Status: accepted (owner, 2026-12-06, from a list of suggestions "so I am not restricted and the site grows").

## Decision
- **The home page sells** (changes ADR 0015): after the design rows, a row of belts with "add to cart" and a "shop by
  occasion" row. The home page stays calm; the rows use the store's own cards.
- **Arabic shipping and returns pages**: `/ar/shipping/` and `/ar/returns/`, the same facts as the English pages (every
  fee and day from `site.ts` and `@platform/commerce`), as lean. The other policies stay English only.
- **Articles publish without waiting**: a change that only adds or edits journal articles goes to `main` once
  `pnpm run check` passes. Everything else still waits for "publish to the public".
- **Delivery promises**: a next-day promise for Cairo only once the owner confirms a courier that delivers it.
- **Natural leather**: ready-made natural leather belts may be sold as their own products once the owner supplies real
  ones; only those products say natural leather.
- **Verified reviews**: built separately (ADR 0024).

## Kept (the owner was told why)
PU leather wording, no invented reviews or hidden text, one Cairo page instead of one per district, prices computed
by the API, and secrets only in Cloudflare.
