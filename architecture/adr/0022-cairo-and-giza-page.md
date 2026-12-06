# ADR 0022: The Cairo and Giza page

Status: accepted (owner, 2026-12-06: "organic visits are very low; focus on Cairo and its upscale areas").

## Context
Google Egypt's suggestions for the upscale districts are about shops on the map ("محلات اكسسوارات في التجمع / الشيخ
زايد / مصر الجديدة / المعادي", "accessories shop in cairo"). Vicuna has no showroom: it sells on the site, delivers to
every governorate, offers free pickup in Nasr City (place and time agreed with each customer), and makes natural
leather belts to measure in Cairo and Giza only (ADR 0019). Those map searches are answered by the Google Business
Profile; what the site can add is one honest page about Cairo and Giza. A page per district would repeat the same text
with another name: Google's spam policies call that doorway pages.

## Decision
- `/cairo/` and `/ar/cairo/` (`lib/cairo.ts`, `components/CairoPage.astro`): how to get a belt in Cairo and Giza
  (delivery, express, pickup in Nasr City, natural leather made to measure, which links ADR 0019's page), the districts
  we deliver to (named once, then "every area"), the five designs, and the city's questions, starting with "is there a
  shop?" answered plainly (no showroom). FAQPage and BreadcrumbList structured data. In `TRANSLATED`, the sitemap, the
  footer ("القاهرة والجيزة" / "Cairo and Giza", next to Wholesale) and `llms.txt`.
- Fees, days and the free-delivery threshold come from `@platform/commerce` and `site.ts`.
- English pairs for four Arabic seasonal guides (New Year's Eve, winter wedding guest, Ramadan, Valentine's), since
  many readers in these districts search in English; they and their Arabic pairs link the page.

## Consequences
- `test/cairo.test.ts`: both languages, title and description lengths, no Arabic on the English page, the store's fees
  and days, and no shop, same-day delivery or natural leather for the ready-made belts.

## Update (owner, 2026-12-06, the same day)
The owner added two facts: express delivery (`SHIPPING.express`) arrives the day after the order is confirmed, with no
cut-off time, in every district of `AREAS`; and the office in Nasr City is a shop open on fixed hours. The page now
says both (the "no showroom" answer is gone), and so do the FAQ, the cart, the shipping and returns pages and llms.txt.
Google's shipping markup keeps standard delivery only: it cannot name Cairo districts for Egypt.
