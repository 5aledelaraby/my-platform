// The belts listed on a page as structured data (ItemList of Products), for the belts page and the design pages.
// Ahrefs Site Audit (2026-11-10) reported the design pages as listing pages without Product or ItemList schema.
import { PIASTERS_PER_EGP, priceOf } from "@platform/commerce";
import type { CatalogProduct } from "@platform/commerce";
import { productListJsonLd, serializeJsonLd } from "@platform/seo";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";
import { beltsUrl, colourDescription, imageOf, productName } from "../store.ts";
import { offerTerms } from "./offer-terms.ts";

/** Serialized ItemList of the given belts, in page order, for Base's listJsonLd. */
export function productListOf(lang: Lang, list: readonly CatalogProduct[]): string {
  return serializeJsonLd(
    productListJsonLd(
      list.map((p) => ({
        name: productName(lang, p),
        description: colourDescription(lang, p),
        url: `${site.url}${beltsUrl(lang, p.id)}`,
        image: `${site.url}${imageOf(p)}`,
        brand: site.nameEn,
        price: priceOf(p) / PIASTERS_PER_EGP,
        currency: "EGP",
      })),
      offerTerms,
    ),
  );
}
