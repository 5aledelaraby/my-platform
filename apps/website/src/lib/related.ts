// "Read next" under a journal guide: the guides about the same belts and occasions, and one more so that every guide is
// reached. Before this (2026-12-25) every guide listed the three newest ones, so a handful of seasonal guides had a
// link from every page and most of the others from two or three. Pure (no Astro), so it is tested directly.

/** What the choice needs to know of a guide. */
export interface RelatedInput {
  slug: string;
  /** Belts and designs the guide shows. */
  products: readonly string[];
  /** Belts, designs and occasions it links to in its text. */
  links: readonly string[];
}

/**
 * The guides to read after `slug`, from `list` (one language, newest first): the closest ones, then the guide that
 * follows it in the list (the last one is followed by the first), so each guide is linked from at least one other.
 * Two guides are close when they share belts or occasions; one that few guides share (an abaya, an engagement) counts
 * more than one that nearly all do. Equal guides keep the order of the list.
 */
export function readNext<T extends RelatedInput>(list: readonly T[], slug: string, count = 3): T[] {
  const at = list.findIndex((a) => a.slug === slug);
  const self = list[at];
  if (!self || count < 1) return [];
  const topics = (a: T): Set<string> => new Set([...a.products, ...a.links]);
  const seenIn = new Map<string, number>();
  for (const a of list) for (const id of topics(a)) seenIn.set(id, (seenIn.get(id) ?? 0) + 1);
  const mine = topics(self);
  const closeness = (a: T): number => [...topics(a)].reduce((n, id) => n + (mine.has(id) ? 1 / (seenIn.get(id) ?? 1) : 0), 0);

  const following = list.length > 1 ? list[(at + 1) % list.length] : undefined;
  const closest = list
    .filter((a) => a !== self && a !== following)
    .map((a) => ({ a, n: closeness(a) }))
    .sort((x, y) => y.n - x.n)
    .slice(0, count - 1)
    .map((x) => x.a);
  return following ? [...closest, following] : closest;
}
