# ADR 0024: Verified customer reviews

Status: accepted (owner, 2026-12-06, "real reviews" from the growth list, ADR 0023).

## Context
The site never showed reviews or ratings, because none were real and verifiable (AGENTS.md). The owner asked for real
ones: reviews help a shopper choose, and Google shows stars only for reviews written by real customers.

## Decision
- **Who can review**: only a customer whose order was delivered, proved by the order number and the mobile number the
  order was placed with, one review per belt per order (`UNIQUE (order_id, product_id)`, migration 0007). Every
  failure (no such order, not delivered yet, another phone) gets the same answer, so the form cannot be used to find
  out who placed an order. Five tries a minute per visitor (`REVIEW_LIMIT`). The phone is used only to check the order
  and is not stored with the review.
- **The form**: `/review/` and `/ar/review/` (`ReviewPage.astro`, `scripts/review.ts`), noindex, not in the sitemap.
  When the owner marks an order delivered, his Telegram message carries the link with the order number filled in, to
  send to the customer. Every delivered order gets the link, never only the happy customers.
- **Approval**: a review waits as `pending` until the owner publishes or rejects it in the admin ("التقييمات" tab);
  he gets a Telegram message for each new one. The admin suggests rejecting only abuse, adverts or personal data, not a
  review for being negative: Google's review rules forbid removing honest reviews and soliciting only good ones, and
  showing only good reviews would mislead buyers. The decision is the owner's. The store never writes, edits or
  invents a review.
- **Showing them**: `GET /api/reviews?product=<id>` returns approved reviews only, with their count and average. The
  site Worker writes them into the belt's page before it leaves (`lib/reviews.ts`): a section in place of the empty
  slot, and `aggregateRating` plus the latest ten `review`s on the page's own product in its `ProductGroup` JSON-LD. A
  belt with no approved review is served exactly as built: no stars and no empty section. Both are in the HTML, never
  added by a script in the browser.
- **Promo codes report** (same change): each code in the admin shows how many orders used it and their total, not
  counting cancelled orders, so a code per influencer shows what each one brought.

## Consequences
- Migration 0007 must be applied to both databases (`vicuna-db`, `vicuna-db-staging`) before this API reaches `main`;
  until then `/api/health` answers 503 and reviews cannot be sent (orders are not affected).
- The privacy policy lists reviews (what is collected, that the phone is never published, how long they stay).
- Reviews are not sent to Google Merchant Center as a product ratings feed: that program needs at least 50 reviews.

## Update (owner, 2026-12-06): review links for earlier customers
- **One-time review links**: in the admin ("التقييمات" tab) the owner makes a link for a customer who bought before the
  site, so her order is not in the database; for one belt or for any. He sends it on WhatsApp or Facebook. She writes
  her own review on the site with it, once; it waits for his approval like the others, and once approved counts like
  them, on the page and in the JSON-LD: it is a review a customer wrote on this site. Stored with order id
  `I-<token>`; the link is marked used in the same transaction (migration 0008, `review_invites`). The link's label is
  the owner's own note on who it is for and is never shown.
- The admin asks him to send links only to real customers, with no gift or discount for the review: Google forbids
  fake or undisclosed incentivized reviews (review snippet guidelines, July 2026).
- The summary line under "Customer reviews" now says "from Vicuna customers", not "who received their orders", because
  a link review is not checked against an order.
- Reviews copied from other sites (the old Facebook pages) do not go into the stars or the JSON-LD: Google does not use
  republished reviews for rich results and its guidelines forbid aggregating them; the owner was told. If he sends them,
  they are shown as their own section, with their source.
- Migration 0008 goes into both databases before this reaches `main`, like 0007.
