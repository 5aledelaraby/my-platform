// Product highlights and product details for Google Merchant Center (the feed's product_highlight and product_detail
// columns; ADR 0021): short facts Google shows on a product's listing in Shopping and free listings. Only what the belt
// pages already say: the design, its measurements (lib/designs.ts), the material and craft rows (lib/design-copy.ts) and
// the styling note, shortened. A text feed separates several values with commas, so no value may hold an ASCII comma
// (Arabic text uses "،"), and a product detail is "section:name:value" with exactly two colons.
import type { CatalogProduct } from "@platform/commerce";
import type { Lang } from "../site.ts";
import { designOf } from "./designs.ts";

/** What sets each design apart, then how to wear it: one line each, from the design text and its styling note. */
const DESIGN_LINES: Readonly<Record<string, Record<Lang, { feature: string; wear: string }>>> = {
  pattern: {
    en: { feature: "Wide waist belt with a raised signature pattern and a thin tie", wear: "Suits plain pieces such as a quiet long dress or an open kimono" },
    ar: { feature: "حزام وسط عريض بنقشة بارزة مميزة ورباط رفيع", wear: "يليق بالقطع السادة مثل الفستان الطويل الهادئ والكيمونو المفتوح" },
  },
  lace: {
    en: { feature: "Embroidered lace waist belt with a thin tie", wear: "Suits satin and chiffon dresses for an engagement or a quiet evening" },
    ar: { feature: "حزام وسط من الدانتيل المطرّز برباط رفيع", wear: "يليق بفساتين الساتان والشيفون للخطوبة وكتب الكتاب والسهرة الهادئة" },
  },
  "wide-tie": {
    en: { feature: "Wide wrap waist belt with wide ties to tie as a bow or a knot or a twist", wear: "Suits a plain long dress or a shirt with wide trousers or an abaya" },
    ar: { feature: "حزام وسط عريض برباط عريض يُربط فيونكة أو عقدة أو جدلة", wear: "يليق بالفستان السادة الطويل وبالقميص مع البنطلون الواسع وبالعباية" },
  },
  "thin-tie": {
    en: { feature: "Wide waist belt with a thin tie that adjusts to your waist", wear: "Suits a fitted dress or a shirt dress or a blouse with a skirt" },
    ar: { feature: "حزام وسط عريض برباط رفيع يُضبط على مقاس الخصر", wear: "يليق بالفستان المجسّم وفستان القميص والبلوزة مع الجيبة" },
  },
  ruffle: {
    en: { feature: "Ruffles above and below with a tie in the middle", wear: "Suits a plain fitted or straight dress or a long shirt" },
    ar: { feature: "كشكشة من الأعلى والأسفل ورباط يُربط في المنتصف", wear: "يليق بالفستان السادة الضيق أو المستقيم وبالقميص الطويل" },
  },
};

const WORDS: Record<Lang, { croc: string; material: string; lining: string; craft: string; and: (a: string, b: string) => string }> = {
  en: {
    croc: "Croc print with a raised texture",
    material: "Imported vegan leather",
    lining: "Imported vegan leather lining",
    craft: "Laser-cut and sewn by hand",
    and: (a, b) => `${a} and ${b}`,
  },
  ar: {
    croc: "نقشة كروكو بملمس بارز",
    material: "جلد مستورد",
    lining: "بطانة من جلد مستورد",
    craft: "قصّ بالليزر وخياطة يدوية",
    and: (a, b) => `${a} و${b}`,
  },
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The design's lines, or an error naming the design that has none (tests: every design of the catalogue has them). */
function linesOf(lang: Lang, style: string): { feature: string; wear: string } {
  const lines = DESIGN_LINES[style]?.[lang];
  if (!lines) throw new Error(`Missing product highlights for design ${style}`);
  return lines;
}

/** The belt's highlights, most telling first: the design, croc print, size, material, craft, how to wear it. */
export function highlightsOf(lang: Lang, p: CatalogProduct): string[] {
  const w = WORDS[lang];
  const { feature, wear } = linesOf(lang, p.style);
  // "14 cm wide and 140 cm long", then any further measurement on its own (the ruffle's elastic).
  const [first, second, ...more] = designOf(p.style).specs[lang];
  const size = first ? [second ? w.and(first, second) : first, ...more.map(capitalize)] : [];
  return [feature, ...(p.texture === "croc" ? [w.croc] : []), ...size, p.style === "lace" ? w.lining : w.material, w.craft, wear];
}

/** The belt's measurements and make as "section:name:value", in the feed's language. */
export function detailsOf(lang: Lang, p: CatalogProduct): string[] {
  const cm = designOf(p.style).cm ?? {};
  const ar = lang === "ar";
  const size = ar ? "المقاسات" : "Dimensions";
  const general = ar ? "عام" : "General";
  const unit = ar ? "سم" : "cm";
  return [
    ...(cm.width ? [`${size}:${ar ? "العرض" : "Width"}:${cm.width} ${unit}`] : []),
    ...(cm.length ? [`${size}:${ar ? "الطول" : "Length"}:${cm.length} ${unit}`] : []),
    ...(cm.stretch ? [`${size}:${ar ? "الطول بعد التمدد" : "Stretched length"}:${cm.stretch} ${unit}`] : []),
    `${general}:${ar ? "طريقة الربط" : "Fastening"}:${ar ? "رباط" : "Tie"}`,
    `${general}:${ar ? "الصنعة" : "Craft"}:${WORDS[lang].craft}`,
  ];
}
