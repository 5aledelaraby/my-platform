# ADR 0019: The made-to-measure natural leather page under the belts collection

Status: accepted (2026-11-26). Adds to ADR 0009 (the belts collection and its namespace), ADR 0017 (every store page in
both languages) and ADR 0018 (shop-by-occasion pages).

## Context
Vicuna's regular belts are PU leather; natural leather is offered only as belts made to the customer's measurements
(owner, 2026-11): in Cairo and Giza a woman from the Vicuna team meets the customer, takes her measurements, shows her
the leathers in person, and they agree the design and price before work starts. The site said so only in two FAQ
answers, so a search for "حزام جلد طبيعي حريمي", "تفصيل حزام جلد" or "حزام تفصيل" (Google's suggestions for Egypt,
2026-11-26) had no page to land on.

## Decision
- One page in each language: `/collections/vicuna-belts/natural-leather/` and `/ar/collections/vicuna-belts/natural-leather/`
  (`NaturalLeatherPage.astro`, words in `lib/natural-leather.ts`). The id shares the namespace of designs, belts and
  occasions and is permanent.
- The page says only what the owner said: what the service is, its four steps, the difference from the PU leather of
  the ready-made belts (the same words as the FAQ), Cairo and Giza only, and a WhatsApp button to book. No product
  cards, no price, no delivery time. Structured data: a `Service` (provider Vicuna, areas Cairo and Giza) and the
  breadcrumbs.
- Links: the footer's belts group, and one line at the foot of the belts page. It is in the sitemap and in `/llms.txt`.

## Consequences
- Two more pages. `test/natural-leather.test.ts` checks the id, the lengths of the title and description, the
  languages, and that no number (price, size, time) is typed into the words.
- The journal guides still never mention natural leather (`test/articles.test.ts`), so they do not link to this page.
