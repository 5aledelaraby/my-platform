// Website-side view of the catalog: URLs, English copy, display helpers. Prices and ids come from @platform/commerce.
import { catalog, formatEgp, priceOf } from "@platform/commerce";
import type { CatalogProduct, CatalogStyle } from "@platform/commerce";
import { langPath } from "./site.ts";
import type { Lang } from "./site.ts";

const styleEn: Record<string, { name: string; headline: string; intro: string }> = {
  lace: {
    name: "Lace",
    headline: "Lace vegan leather belt",
    intro: "Embroidered lace on a vegan leather lining, with a thin tie.",
  },
  "wide-tie": {
    name: "Wide Tie",
    headline: "Wide self-tie waist belt with wide ties",
    intro: "A wide, soft stretch vegan leather belt with wide ties that wrap the waist. Tie it your way: a bow, a knot or a twist.",
  },
  "thin-tie": {
    name: "Thin Tie",
    headline: "Wide waist belt with an adjustable thin tie",
    intro: "A wide vegan leather belt with a thin tie that adjusts to your waist. Plain or croc print.",
  },
  ruffle: {
    name: "Ruffle",
    headline: "Ruffle vegan leather belt",
    intro: "A belt with ruffles above and below and a tie in the middle. The elastic inside fits it exactly to your waist.",
  },
  pattern: {
    name: "Signature Pattern",
    headline: "Wide waist belt with a signature pattern",
    intro: "A wide vegan leather belt with a raised pattern and a thin tie that adjusts to your waist.",
  },
};

// English product names are built from the id words.
const colorWordsEn: Record<string, string> = {
  black: "Black", white: "White", red: "Red", gold: "Gold", caramel: "Caramel", silver: "Silver", mustard: "Mustard",
  burgundy: "Burgundy", taupe: "Taupe", blush: "Blush", green: "Green", cognac: "Cognac", brown: "Brown", grey: "Grey",
  rose: "Rose", pink: "Pink", orange: "Orange", camel: "Camel", sky: "Sky", blue: "Blue", royal: "Royal",
  navy: "Navy", wine: "Wine", beige: "Beige", croc: "Croc", snake: "Snake",
};

export const styles: readonly CatalogStyle[] = catalog.styles;
export const products: readonly CatalogProduct[] = catalog.products;

/** ADR 0009. Product ids are permanent; this path is not. */
export const BELTS_PATH = "/collections/vicuna-belts/";

const styleById = new Map(styles.map((s) => [s.id, s]));
const productById = new Map(products.map((p) => [p.id, p]));

// ADR 0009: styles and products share one namespace under the belts collection.
for (const p of products) {
  if (styleById.has(p.id)) throw new Error(`Product id "${p.id}" collides with a style slug under ${BELTS_PATH}`);
}

export function getStyle(id: string): CatalogStyle {
  const s = styleById.get(id);
  if (!s) throw new Error(`Unknown style ${id}`);
  return s;
}
export const getProduct = (id: string): CatalogProduct | undefined => productById.get(id);
export const productsOfStyle = (styleId: string): CatalogProduct[] => products.filter((p) => p.style === styleId);

export function styleText(lang: Lang, id: string): { name: string; headline: string; intro: string } {
  const s = getStyle(id);
  if (lang === "ar") return { name: s.name, headline: s.headline, intro: s.intro };
  const en = styleEn[id];
  if (!en) throw new Error(`Missing English copy for style ${id}`);
  return en;
}

export function productName(lang: Lang, p: CatalogProduct): string {
  if (lang === "ar") return p.name;
  // Ids are "<design>-<pattern?>-<colour>", e.g. thin-tie-croc-black.
  const words = p.id.slice(p.style.length + 1).split("-");
  return [styleText("en", p.style).name, ...words.map((w) => colorWordsEn[w] ?? w)].join(" ");
}

/** The style's base price (the lowest in the style). */
/** The product name without its design ("كروكو أسود", "Croc Black"), for "Colour:" labels next to the design name. */
export function shadeName(lang: Lang, p: CatalogProduct): string {
  const full = productName(lang, p);
  const prefixes = lang === "ar" ? ["رباط عريض ", "رباط رفيع ", `${getStyle(p.style).name} `] : [`${styleText("en", p.style).name} `];
  const hit = prefixes.find((x) => full.startsWith(x));
  return hit ? full.slice(hit.length) : full;
}
/** A belt described in a sentence or two, for structured data: its design's text, then the colour that sets it apart. */
export const colourDescription = (lang: Lang, p: CatalogProduct): string =>
  `${styleText(lang, p.style).intro} ${lang === "ar" ? "اللون" : "Colour"}: ${shadeName(lang, p)}.`;
/**
 * The name as Egyptians search for it, for the page title and description only (the page itself keeps the product
 * name): "حزام عريض أبيض برباط", "حزام دانتيل أبيض". English keeps the product name.
 */
export function searchName(lang: Lang, p: CatalogProduct): string {
  if (lang !== "ar") return productName(lang, p);
  const shade = shadeName(lang, p);
  if (p.style === "wide-tie") return `حزام عريض ${shade} برباط`;
  if (p.style === "thin-tie") return `حزام ${shade} برباط رفيع`;
  return `حزام ${getStyle(p.style).name} ${shade}`;
}
/**
 * What people search for, for each design (owner, 2026-11-16: page titles that start with the search words, like the
 * big belt shops). Arabic keeps "حزام خصر" (brand wording rule). Used at the start of the product page title.
 */
const SEARCH_PHRASE: Readonly<Record<string, Record<Lang, string>>> = {
  pattern: { en: "Wide Waist Belt with a Signature Pattern", ar: "حزام خصر عريض بنقشة مميزة" },
  // The lace belt ties with a satin bow, and the wide tie makes a big bow (Google Egypt: "حزام فيونكة", "حزام فستان فيونكه").
  lace: { en: "Lace Waist Belt with Satin Bow for Dresses", ar: "حزام خصر دانتيل بفيونكة ساتان للفستان" },
  "wide-tie": { en: "Wide Waist Belt with Wide Tie for Dresses", ar: "حزام خصر عريض برباط فيونكة للفستان" },
  "thin-tie": { en: "Wide Waist Belt with Thin Tie", ar: "حزام خصر عريض برباط رفيع" },
  ruffle: { en: "Ruffle Waist Belt with Elastic", ar: "حزام خصر كشكشة بأستك" },
};

/** The product page's <title>: the search words for its design, its colour, then the brand. */
export function productTitle(lang: Lang, p: CatalogProduct): string {
  const phrase = SEARCH_PHRASE[p.style]?.[lang];
  if (!phrase) throw new Error(`Missing search phrase for design ${p.style}`);
  return lang === "ar" ? `${phrase} – ${shadeName(lang, p)} | فيكونا` : `${phrase} – ${shadeName(lang, p)} | Vicuna`;
}
export const price = (id: string): string => formatEgp(getStyle(id).price);
export const priceOfProduct = (p: CatalogProduct): string => formatEgp(priceOf(p));
/** True when some products of the style cost more than its base price (patterned belts). */
export const hasHigherPrices = (styleId: string): boolean => productsOfStyle(styleId).some((p) => priceOf(p) !== getStyle(styleId).price);
export const imageOf = (p: CatalogProduct): string => `/img/products/${p.id}.webp`;

/**
 * A soft tint of the belt's own colour, behind its own photo on cards and on its page (ADR 0025): 14% of the colour on
 * white. Very light belts (white, cream) keep the stone background, so a white belt never sits on white.
 */
export function tintOf(p: CatalogProduct): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(p.hex);
  if (!m) return "var(--stone)";
  const [r, g, b] = [m[1]!, m[2]!, m[3]!].map((h) => parseInt(h, 16)) as [number, number, number];
  if ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.75) return "var(--stone)";
  const mix = (c: number) => Math.round(c * 0.14 + 255 * 0.86);
  return `rgb(${mix(r)} ${mix(g)} ${mix(b)})`;
}
export const thumbOf = (p: CatalogProduct): string => `/img/products/${p.id}-480.webp`;
/** Every size of the product photo (square): 480, 800 and 1200 px wide. */
export const srcsetOf = (p: CatalogProduct): string =>
  `/img/products/${p.id}-480.webp 480w, /img/products/${p.id}-800.webp 800w, /img/products/${p.id}.webp 1200w`;
/** First product of a style, used as its cover image. */
export const coverOf = (styleId: string): CatalogProduct => {
  const first = products.find((p) => p.style === styleId);
  if (!first) throw new Error(`Style ${styleId} has no products`);
  return first;
};
/** The belts collection: one full page (story and every belt), with styles and products under it. */
export const beltsUrl = (lang: Lang, slug?: string): string => langPath(lang, slug ? `${BELTS_PATH}${slug}/` : BELTS_PATH);
