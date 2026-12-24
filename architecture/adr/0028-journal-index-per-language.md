# ADR 0028: The journal has an index in each language

Status: accepted with the owner's merge of its pull request (December 2026). Amends ADR 0016 and ADR 0017 for the index only.

## Context
Guides in both languages were listed on one page, `/journal/style-guides/`, with an English title and text. The Arabic
guides (more than half of them) were at the end of it, and an Arabic reader who opened "المقالات" from `/ar/` landed on
an English page. Google had no Arabic page to show for the journal as a whole. "Read next" under every guide listed
the three newest guides, so a few seasonal ones were linked from every page and most others from two or three.

## Decision
- `/journal/style-guides/` lists the English guides and `/ar/journal/style-guides/` the Arabic ones (`JournalPage.astro`,
  `journalPath` in `site.ts`), each a hreflang alternate of the other and linked to it. Footer, breadcrumbs, "all
  guides" links and the RSS feed point to the index in the page's language.
- The guides keep their addresses: every guide, in either language, stays under `/journal/style-guides/<slug>/`.
- "Read next" (`lib/related.ts`) lists the closest guides (shared belts and occasions, rare ones counting more) and the
  one that follows in the list, so each guide is linked from at least one other. `test/related.test.ts` checks it.

## Consequences
- One more indexable page, in the sitemap. No redirects.
- A new guide needs nothing more than before; it appears in its language's index by itself.
