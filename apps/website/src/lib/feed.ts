// The product feed for Meta (Commerce Manager, "Vicuna designs catalog") and Google Merchant Center (product source
// "PRODUCTS SOURCE EN", language English, Egypt), served at /catalog/products.csv like on the old site, with the same
// columns plus Google's product highlights and details and a lifestyle photo (2026-12-01, ADR 0021). Product ids are the catalogue ids, the same ids
// the Pixel sends as content_ids and the product pages use as sku, so catalog ads match each visitor's belts.
// Every row is "in stock": the site Worker drops sold-out rows when it serves the file (ADR 0013).
// An Arabic copy for Google Merchant Center (owner, 2026-11-10; ADR 0017) is served at /catalog/products-ar.csv: the same
// ids, prices and photos, with Arabic titles, descriptions, colours and product types, linking to the Arabic pages (/ar/).
// Merchant Center reads it as its own product source ("PRODUCTS SOURCE AR", language Arabic, Egypt; owner, 2026-11-10).
// It is for Google only, so it leaves out Meta's fb_product_category column, which Merchant Center flags as unrecognized.
// Meta keeps the English file.
import { productName, shadeName, styleText } from "../store.ts";
import type { Lang } from "../site.ts";
import { PIASTERS_PER_EGP, catalog, priceOf } from "@platform/commerce";
import type { CatalogProduct } from "@platform/commerce";
import { gtinOf, mpnOf } from "./identifiers.ts";
import { detailsOf, highlightsOf } from "./highlights.ts";

export const FEED_PATH = "/catalog/products.csv";
export const AR_FEED_PATH = "/catalog/products-ar.csv";
export const FEED_HEADER = [
  "id", "title", "description", "availability", "condition", "price", "link", "image_link", "additional_image_link",
  "brand", "google_product_category", "fb_product_category", "product_type", "item_group_id", "color", "material", "gender", "age_group",
  "identifier_exists", "mpn", "gtin", "product_highlight", "product_detail", "lifestyle_image_link",
] as const;
/** Columns only Meta reads: left out of the Google-only Arabic feed. */
const META_ONLY_COLUMNS: ReadonlySet<string> = new Set(["fb_product_category"]);
/** The Arabic feed's columns: the English ones without Meta's. */
export const AR_FEED_HEADER = FEED_HEADER.filter((c) => !META_ONLY_COLUMNS.has(c));

/**
 * Every belt has Vicuna's own model number (MPN) with the brand, and a GTIN only when its real barcode is on record
 * (lib/identifiers.ts; owner, 2026-11-16, replacing "no GTIN or MPN" of 2026-10-17). Brand + MPN are manufacturer
 * identifiers, so the feed says they exist.
 */
const IDENTIFIER_EXISTS = "yes";

/**
 * Belts whose on-model photo goes with them as an extra and lifestyle image (owner, 2026-12-01; ADR 0021). The on-model
 * photos are AI-made and say so in the file (lib/ai-photo.ts), as Google requires; JPEG copies live in
 * /catalog/img/looks/. Only photos whose belt matches the real one: in the white lace and brown ruffle photos the belt
 * looks different (a beaded gold belt; a darker brown), so they stay out.
 */
export const FEED_LOOKS: ReadonlySet<string> = new Set([
  "wide-tie-white", "wide-tie-mustard", "wide-tie-burgundy", "wide-tie-green", "wide-tie-black",
  "thin-tie-red", "thin-tie-rose", "thin-tie-orange", "thin-tie-camel", "thin-tie-green", "thin-tie-sky-blue", "thin-tie-royal-blue",
  "thin-tie-croc-wine", "thin-tie-croc-pink", "ruffle-red",
]);

/** Designs kept off the ad catalogue and sold on the site only (owner, 2026-10-16: "Signature pattern"). */
export const NOT_IN_FEED: ReadonlySet<string> = new Set(["pattern"]);

const cell = (v: string | number) => `"${String(v).replace(/"/g, '""').replace(/\s+/g, " ").trim()}"`;

export interface FeedOptions {
  siteUrl: string;
  brand: string;
  productUrl: (p: CatalogProduct) => string;
  /** The language of the titles, descriptions, colours and product types. English unless given. */
  lang?: Lang;
}

/**
 * The words that change with the feed's language. The fixed values Google and Meta read (availability, condition,
 * gender, age group, the categories) stay as they are in every language.
 */
const FEED_WORDS: Record<Lang, { title: (name: string) => string; material: string; type: (design: string) => string }> = {
  // e.g. "Thin Tie Croc Black Waist Belt"
  // product_type starts at "women's accessories": how many people in Egypt search (Google suggestions, 2026-11-26).
  en: { title: (name) => `${name} Waist Belt`, material: "PU leather", type: (design) => `Women's accessories > Belts > ${design}` },
  // e.g. "حزام خصر رباط رفيع أحمر من جلد PU" (AGENTS.md: "حزام خصر", and regular belts are "جلد PU")
  ar: { title: (name) => `حزام خصر ${name} من جلد PU`, material: "جلد PU", type: (design) => `إكسسوارات حريمي > أحزمة الخصر > ${design}` },
};

export function buildFeedCsv(o: FeedOptions): string {
  const lang = o.lang ?? "en";
  const words = FEED_WORDS[lang];
  // English is read by Meta and Google; Arabic by Google only.
  const keep = FEED_HEADER.map((c) => lang === "en" || !META_ONLY_COLUMNS.has(c));
  const rows = catalog.products.filter((p) => !NOT_IN_FEED.has(p.style)).map((p) => {
    const st = styleText(lang, p.style);
    const look = FEED_LOOKS.has(p.id) ? `${o.siteUrl}/catalog/img/looks/${p.id}.jpg` : "";
    return [
      p.id,
      words.title(productName(lang, p)),
      `${st.headline}. ${st.intro}`,
      "in stock",
      "new",
      `${(priceOf(p) / PIASTERS_PER_EGP).toFixed(2)} EGP`,
      o.productUrl(p),
      `${o.siteUrl}/catalog/img/${p.id}.jpg`,
      look,
      o.brand,
      "169",
      "Clothing & Accessories > Accessories > Belts",
      words.type(st.name),
      p.style,
      shadeName(lang, p),
      words.material,
      "female",
      "adult",
      IDENTIFIER_EXISTS,
      mpnOf(p),
      gtinOf(p),
      // Google only (Meta ignores them): several values in one cell, separated by commas (lib/highlights.ts).
      highlightsOf(lang, p).join(","),
      detailsOf(lang, p).join(","),
      look,
    ]
      .filter((_, i) => keep[i])
      .map(cell)
      .join(",");
  });
  return [(lang === "en" ? FEED_HEADER : AR_FEED_HEADER).join(","), ...rows].join("\n") + "\n";
}

/**
 * Local inventory for Google Merchant Center (free local listings, owner 2026-10-17): the same belts and the same
 * single stock as the website, offered for pickup at Vicuna in Nasr City. `store_code` must equal the store code set on
 * the Google Business Profile (Edit profile > Store code). The id stays the first column so feedWithStock() drops the
 * sold-out rows here too.
 */
export const LOCAL_FEED_PATH = "/catalog/local-inventory.csv";
export const STORE_CODE = "01706577143159247027";
export const LOCAL_FEED_HEADER = ["id", "store_code", "availability", "price", "pickup_method", "pickup_sla"] as const;

export function buildLocalInventoryCsv(): string {
  const rows = catalog.products
    .filter((p) => !NOT_IN_FEED.has(p.style))
    .map((p) => [p.id, STORE_CODE, "in_stock", `${(priceOf(p) / PIASTERS_PER_EGP).toFixed(2)} EGP`, "reserve", "multi-day"].map(cell).join(","));
  return [LOCAL_FEED_HEADER.join(","), ...rows].join("\n") + "\n";
}

/** Drops the rows of sold-out products (tracked at zero), so Meta and Google stop showing them until restocked. */
export function feedWithStock(csv: string, isSoldOut: (id: string) => boolean): string {
  return csv
    .split("\n")
    .filter((line, i) => {
      if (i === 0 || line === "") return true;
      const id = /^"([^"]*)"/.exec(line)?.[1];
      return !(id && isSoldOut(id));
    })
    .join("\n");
}
