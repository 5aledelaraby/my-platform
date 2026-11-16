// What each design (style) needs besides the catalogue: its size and fit, as the owner gave them (2026-10-16), shown
// on the product page. Empty when not given; the product page then shows the usual size.
import type { Lang } from "../site.ts";

export interface Design {
  specs: Record<Lang, readonly string[]>;
  /** The same measurements as numbers, for the product's structured data (only those the owner gave). */
  cm?: { width?: number; length?: number; /** Longest length when stretched (elastic). */ stretch?: number };
}

export const designs: Readonly<Record<string, Design>> = {
  // Signature pattern (owner, 2026-11-16): 15 cm wide, 180 cm long.
  pattern: { specs: { ar: ["العرض 15 سم", "الطول 180 سم"], en: ["15 cm wide", "180 cm long"] }, cm: { width: 15, length: 180 } },
  // Lace: 10 cm wide, 90 cm long (owner, 2026-11-16).
  lace: { specs: { ar: ["العرض 10 سم", "الطول 90 سم"], en: ["10 cm wide", "90 cm long"] }, cm: { width: 10, length: 90 } },
  "wide-tie": { specs: { ar: ["العرض 14 سم", "الطول 140 سم"], en: ["14 cm wide", "140 cm long"] }, cm: { width: 14, length: 140 } },
  "thin-tie": { specs: { ar: ["العرض 10 سم", "طول البطن 90 سم"], en: ["10 cm wide", "90 cm around the waist"] }, cm: { width: 10 } },
  // Ruffle (owner, 2026-11-16): 12 cm wide, 60 cm long, elastic inside stretches it to 140 cm, so it fits the waist exactly.
  ruffle: {
    specs: {
      ar: ["العرض 12 سم", "الطول 60 سم", "بداخله أستك يتمدد حتى 140 سم فيضبط على مقاس الخصر بالتحديد"],
      en: ["12 cm wide", "60 cm long", "elastic inside stretches it to 140 cm for an exact fit at the waist"],
    },
    cm: { width: 12, length: 60, stretch: 140 },
  },
};

export function designOf(styleId: string): Design {
  const d = designs[styleId];
  if (!d) throw new Error(`Missing design details for style ${styleId}`);
  return d;
}

const EN_COUNTS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** "لونان" / "Two colours". */
export function colourCount(lang: Lang, n: number): string {
  if (lang === "en") return `${EN_COUNTS[n] ?? n} colour${n === 1 ? "" : "s"}`;
  if (n === 1) return "لون واحد";
  if (n === 2) return "لونان";
  return n <= 10 ? `${n} ألوان` : `${n} لونًا`;
}
