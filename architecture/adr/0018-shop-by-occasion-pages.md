# ADR 0018: "Shop by occasion" pages under the belts collection

Status: accepted (owner, 2026-11-11). Adds to ADR 0009 (the belts collection and its namespace), ADR 0013 (sold-out
belts are hidden) and ADR 0017 (every store page in both languages).

## Context
People in Egypt search for a belt by the occasion more than by the design ("حزام فستان سواريه", "حزام فستان سهرة":
Google's search suggestions for Egypt, 2026-11-10). The site answered those searches only with journal guides. A person
who searches that way wants to buy, so a page of belts serves her better than an article. The owner asked for pages
built around the occasions he sells for: soirée and evening, engagement, birthdays and formal occasions.

## Decision
- Four pages, each a short list of belts picked for one kind of occasion, in the collection layout (`Collection.astro`,
  `OccasionPage.astro`): `soiree-belts`, `engagement-belts`, `birthday-belts`, `formal-belts`.
- They live under the belts collection, next to the designs and the belts: `/collections/vicuna-belts/<occasion>/` and
  `/ar/collections/vicuna-belts/<occasion>/`. Occasion ids share the namespace of design and product ids (ADR 0009),
  are permanent, and the build fails if one collides with a design or a belt.
- The data is `apps/website/src/lib/occasions.ts`: the belts by catalogue id, and the words in both languages (name,
  heading, title, description, one line under the heading, a short "how to choose" note). A page shows its belts in
  catalogue order, so the signature pattern stays first. No prices or colours are typed into the words.
- Because the pages sit under the belts path, the site Worker treats them like any belts page: sold-out belts leave
  the cards and the structured-data list (ADR 0013). They carry the same ItemList of Products as the design pages,
  hreflang both ways, and they are in the sitemap.
- Links: the belts page and the design pages end with "Shop by occasion"; an occasion page has the occasions as its
  tabs and ends with "Shop by design". The journal guides about an occasion link to its page, and the page's "Style
  guides" row shows the guides that link to it. They are not in the main menu, and the home page is unchanged (ADR 0015).

## Consequences
- A new occasion is one entry in `occasions.ts`; `test/occasions.test.ts` checks the ids, the belts, the lengths of the
  title and description, and the wording rules. Removing a belt from the catalogue fails that test until the lists
  are updated.
- Eight more pages are built (four in each language).
- Ads, Merchant Center and product keywords keep pointing at product pages (ADR 0009); these pages are for search.

## Also in this change (owner, 2026-11-11: fuller pages for search)
- The headings of the belts, design and product pages say the kind of product: "أحزمة وسط حريمي", "حزام وسط دانتيل",
  "Lace waist belts", and a small "حزام وسط" / "Waist belt" line above the product name. Tabs and breadcrumbs keep the
  short names.
- Each design page shows the design's one-line description under the heading and, under the belts, a short note on
  how to wear it and the same "More info" rows as the product page, with the design's colours and price read from the
  catalogue (`lib/design-copy.ts`).

## Addendum (2026-11-26): an outfit page
- A fifth page, `abaya-belts` ("مع العباية" / "With an abaya"), answers "حزام عباية", "حزام عباية اسود" and "belt for
  abaya" (Google's suggestions for Egypt). It is an outfit rather than an occasion, so the list under the belts is now
  titled "تسوّقي حسب المناسبة واللبس" / "Shop by occasion and outfit". Its belts and advice follow the two abaya guides.
