// Product identifiers for Google (Merchant Center feed and product structured data), owner 2026-11-16.
// - SKU: the catalogue id (permanent, ADR 0004).
// - MPN: Vicuna's own model number, made from the same permanent id ("VCN-WIDE-TIE-WHITE"). Vicuna is the brand on
//   every belt in the catalogue, so its own model number is the manufacturer part number.
// - GTIN: only the real barcode printed on a product (from GS1, or from the maker of a belt bought ready-made).
//   Never invented: Google checks GTINs against GS1, and a made-up one gets products disapproved. Add each one to
//   GTINS below; the test checks the GS1 check digit.
import type { CatalogProduct } from "@platform/commerce";

/** Real barcodes (GTIN-8, -12, -13 or -14, digits only) by catalogue id. Empty until the owner sends them. */
export const GTINS: Readonly<Record<string, string>> = {};

export const MPN_PREFIX = "VCN-";

/** Vicuna's model number for a belt: "VCN-" + its catalogue id in capitals. */
export function mpnOf(p: Pick<CatalogProduct, "id">): string {
  return `${MPN_PREFIX}${p.id.toUpperCase()}`;
}

/** True when `code` is a GTIN-8/12/13/14 whose last digit is the right GS1 check digit. */
export function isValidGtin(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  // From the right: weights 3, 1, 3, 1, … on the digits before the check digit.
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** The belt's real barcode, or "" when it has none on record. */
export function gtinOf(p: Pick<CatalogProduct, "id">): string {
  return GTINS[p.id] ?? "";
}
