# ADR 0025: A new look: the logo's navy and gold, Reem Kufi headings, the stitched seam

Status: accepted (owner, 2026-12-06). Replaces the look of ADR 0015 (the layout and typeface of casasancho.com).

## Context
The owner asked for a look better than the casasancho-like one, then chose, from three directions shown on phone
mockups (navy and gold "soirée", the belts' own colours, a black-and-oxblood "atelier"), "a professional mix: calm,
clear, and showing we are something unique".

## Decision
- **Colour**: the logo's navy is the ink (`--ink` `#14203B`: text of headings, buttons, prices, the announcement bar);
  a gold from the logo's stripe is the one accent (`--gold` `#B48E45`: link underlines, the seam, footer headings).
  White and stone stay the calm ground. From the "colours" direction: each belt's own photo sits on a soft tint of its
  colour (14% on white, `tintOf` in `store.ts`; very light belts keep stone), on cards and on its page.
- **Type**: headings in Reem Kufi 600, a geometric Kufi with its own Latin letters (self-hosted, OFL, about 9 KB for
  Arabic and 12 KB for Latin, preloaded per language). Body text and belt names stay in Poppins and IBM Plex Sans Arabic.
  No capitals or wide letter spacing on labels, links and buttons. Cormorant Garamond is removed.
- **One signature**: the stitched seam, a short dashed gold line like the stitching on a belt, under the section
  titles, under the announcement bar and over the footer, and under the chosen design and occasion tabs.
- **Shapes**: navy pill buttons, a round navy "+" on cards, soft 10 px corners on photos.
- **Footer**: the owner's photo of a black bow belt stays, under navy instead of black.
- Kept: the on-model photo first, the page structure, phones first, the performance rules (only opacity and transform
  animate, the stylesheet inlined, fonts self-hosted and fingerprinted).
