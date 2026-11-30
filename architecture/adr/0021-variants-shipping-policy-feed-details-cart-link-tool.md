# ADR 0021: Product variants, the store's shipping policy, feed highlights and the cart-link tool

Status: accepted (owner, 2026-12-01: "publish, and do more and stronger work"). Adds to ADR 0013 (sold-out belts
hidden by the site Worker) and ADR 0017 (the Arabic feed for Google).

## Context
Each design comes in several colours, each with its own page, but search engines saw every colour as a separate product
(only `inProductGroupWithID` linked them). Google supports product variant markup (`ProductGroup`, February 2024) and a
store-wide shipping policy under the organization (`hasShippingService`), and its Merchant Center reads product
highlights and product details. The cart links of 2026-11-30 (`?add=`) needed a way for the owner to build them while
answering customers on WhatsApp.

## Decision
- **Variants:** every product page carries Google's multi-page variant markup (`productGroupJsonLd` in `@platform/seo`):
  the design as a `ProductGroup` (`productGroupID` = the design id, `variesBy` colour, plus pattern for Thin Tie, which
  comes plain and in croc), with brand, material, audience and category stated once on the group, this colour in full
  under `hasVariant` (its offer, shipping, returns and warranty unchanged), and the design's other colours by their page
  address only. The group has no `url` (Google: none on multi-page sites). The site Worker's `hideSoldOut` drops the
  sold-out colours from that list, as it already does for cards, swatches and listing data.
- **Store type and shipping policy:** the home pages describe Vicuna as an `OnlineStore` (Google: the most specific
  type). The shipping page alone (Google asks for one page) carries `hasShippingService`: standard delivery to Egypt
  at `SHIPPING.standard` below `SHIPPING.freeOver`, free from it, with the products' handling and transit days. Express
  (its date is agreed with each customer) and pickup have no fixed time to state and are left out.
- **Feeds:** both product feeds gain `product_highlight` (5 to 7 short facts: the design, croc print, size, material,
  craft, how to wear it) and `product_detail` (width, length, stretched length, fastening, craft), in the feed's
  language, from `lib/highlights.ts`. Only facts the belt pages state; no ASCII comma inside a value, because a text
  feed separates values with commas.
- **On-model photos (owner, 2026-12-01: the belt photos are real, the on-model photos are AI-made):** Google requires an
  AI-made image to say so in the file (IPTC digital source type `trainedAlgorithmicMedia` in its XMP). Every on-model
  photo on the site now carries it (`lib/ai-photo.ts`, `scripts/mark-ai-photos.ts`, which adds it without re-encoding;
  `test/ai-photo.test.ts` fails on an unmarked one). JPEG copies in `/catalog/img/looks/` go into both feeds as
  `additional_image_link` and `lifestyle_image_link` for the belts in `FEED_LOOKS`: the 15 whose photo shows the real
  belt. The white lace photo (a beaded gold belt) and the brown ruffle photo (a darker brown) stay out.
- **Cart-link tool:** `/ar/tools/cart-link/` (Arabic, for the owner; noindex, out of the sitemap, linked from nowhere,
  listed in check-dist's `NOINDEX_PAGES`) lists every belt with its live stock (`/api/stock`), and builds the cart link,
  the total with shipping, and a ready message to copy or send on WhatsApp. Links carry `utm_source` (WhatsApp,
  Instagram, Facebook or TikTok), `utm_medium=chat` and `utm_campaign=cart-link`, so GA4 and the owner's visit messages
  show where an order came from (`lib/activity.ts` names WhatsApp). Nothing is stored on the device.

## Consequences
- Tests: `seo.test.ts` (ProductGroup, OnlineStore, ShippingService), `availability.test.ts` (sold-out colours leave the
  variant list), `feed.test.ts` (2 to 10 highlights of at most 150 characters, no commas, details as
  `section:name:value`, no "natural leather"), `cart-link.test.ts` (sources), `activity.test.ts` (WhatsApp).
- A new design needs its lines in `lib/highlights.ts` (the feed fails to build without them).
