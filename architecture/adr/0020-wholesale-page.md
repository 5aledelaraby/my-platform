# ADR 0020: The wholesale page

Status: accepted (owner, 2026-11-26: "add pages that say I sell wholesale"). Adds to ADR 0015 (other areas get their
own top-level section) and ADR 0017 (every store page in both languages).

## Context
Vicuna sells its belts wholesale; buyers were told only through a "Wholesale" e-mail link in the footer. Many searches
in Egypt are for wholesale accessories ("اكسسوارات حريمي جملة", "اكسسوارات بنات جملة", "جملة اكسسوارات نسائية",
"موردين اكسسوارات نسائية", "مصنع احزمة": Google's suggestions for Egypt, 2026-11-26), and none had a page to land on.

## Decision
- One page in each language: `/wholesale/` and `/ar/wholesale/` (`WholesalePage.astro`, words in `lib/wholesale.ts`),
  a top-level section outside the belts collection because its readers are shops, not shoppers.
- It says only what the owner has said: Vicuna imports its leathers, has a factory, its belts are made in Egypt and
  abroad, custom sizes are made on request, and buyers ask for wholesale prices on WhatsApp or by e-mail
  (`site.email`). No wholesale price, minimum quantity, discount or delivery time. The five designs link to their pages,
  where every colour and the retail price are shown. Structured data: a `Service` and the breadcrumbs.
- Links: the footer's "Wholesale" item now opens the page (it used to open an e-mail), and the FAQ answers "Do you sell
  wholesale?". It is in the sitemap and in `/llms.txt`.

## Consequences
- Two more pages. `test/wholesale.test.ts` checks the language pair, the lengths of the title and description, the
  languages, and that no number (price, minimum, time) is typed into the words.
