/**
 * JSON-LD builders. Deliberately minimal and honest:
 * - there is NO aggregateRating / review support. Never add fake ratings (see AGENTS.md, ADR 0005).
 * - prices are passed in major units (pounds) because schema.org expects decimal prices;
 *   convert from piasters at the call site.
 */

export type JsonLd = Record<string, unknown>;

export interface PostalAddressInput {
  streetAddress: string;
  addressLocality: string;
  addressRegion?: string;
  postalCode?: string;
  /** ISO 3166-1 alpha-2, e.g. "EG". */
  addressCountry: string;
}

export interface OrganizationInput {
  name: string;
  /** The registered company name. */
  legalName?: string;
  url: string;
  logo: string;
  email?: string;
  telephone?: string;
  address?: PostalAddressInput;
  /** Only the brand's own official profiles. */
  sameAs?: readonly string[];
  /** Other names people search for the brand by (other spellings and languages). */
  alternateName?: readonly string[];
  /** One plain sentence on what the business is and sells (search engines and AI answers read it). */
  description?: string;
  /** Where the business sells, as ISO 3166-1 alpha-2 country codes, e.g. ["EG"]. */
  areaServed?: readonly string[];
  /** The store's return policy, the same as on each product's offer. */
  returnPolicy?: { country: string; days: number; freeReturn: boolean };
  /**
   * The schema.org type. Google asks for the most specific one: "OnlineStore" for a shop that sells on its website
   * (Google's organization markup guide). Organization when not given.
   */
  type?: "Organization" | "OnlineStore";
  /** The store's standard delivery (Google's merchant shipping policy markup). Google wants it on the shipping page only. */
  shipping?: ShippingServiceInput;
}

/**
 * The store's standard delivery, for Google's merchant shipping policy markup (ShippingService under the Organization):
 * one flat rate to one country, free from an order value when the store has a free-shipping threshold, with the same
 * handling and transit days as each product's offer.
 */
export interface ShippingServiceInput {
  name: string;
  description?: string;
  /** ISO 3166-1 alpha-2, e.g. "EG". */
  country: string;
  currency: string;
  /** The rate in major units (pounds), for orders below `freeFrom`. */
  rate: number;
  /** The order value (major units) from which this delivery is free; left out when it never is. */
  freeFrom?: number;
  handlingDays: readonly [number, number];
  transitDays: readonly [number, number];
}

function shippingServiceJsonLd(s: ShippingServiceInput): JsonLd {
  const destination = { "@type": "DefinedRegion", addressCountry: s.country };
  const transitTime = { "@type": "ServicePeriod", duration: days(s.transitDays) };
  const condition = (orderValue: JsonLd, rate: number): JsonLd => ({
    "@type": "ShippingConditions",
    shippingDestination: destination,
    orderValue: { "@type": "MonetaryAmount", ...orderValue, currency: s.currency },
    shippingRate: { "@type": "MonetaryAmount", value: rate, currency: s.currency },
    transitTime,
  });
  return {
    "@type": "ShippingService",
    name: s.name,
    ...(s.description ? { description: s.description } : {}),
    fulfillmentType: "https://schema.org/FulfillmentTypeDelivery",
    handlingTime: { "@type": "ServicePeriod", duration: days(s.handlingDays) },
    shippingConditions:
      s.freeFrom === undefined
        ? [condition({ minValue: 0 }, s.rate)]
        : [condition({ minValue: 0, maxValue: Math.round((s.freeFrom - 0.01) * 100) / 100 }, s.rate), condition({ minValue: s.freeFrom }, 0)],
  };
}

export function organizationJsonLd(input: OrganizationInput): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": input.type ?? "Organization",
    name: input.name,
    ...(input.alternateName?.length ? { alternateName: [...input.alternateName] } : {}),
    url: input.url,
    logo: input.logo,
    ...(input.legalName ? { legalName: input.legalName } : {}),
    ...(input.email ? { email: input.email } : {}),
    ...(input.telephone ? { telephone: input.telephone } : {}),
    ...(input.address ? { address: { "@type": "PostalAddress", ...input.address } } : {}),
    ...(input.sameAs?.length ? { sameAs: [...input.sameAs] } : {}),
    ...(input.description ? { description: input.description } : {}),
    ...(input.areaServed?.length ? { areaServed: input.areaServed.map((c) => ({ "@type": "Country", name: c })) } : {}),
    ...(input.returnPolicy ? { hasMerchantReturnPolicy: returnPolicyJsonLd(input.returnPolicy) } : {}),
    ...(input.shipping ? { hasShippingService: shippingServiceJsonLd(input.shipping) } : {}),
  };
}

function returnPolicyJsonLd(p: { country: string; days: number; freeReturn: boolean }): JsonLd {
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: p.country,
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: p.days,
    returnFees: p.freeReturn ? "https://schema.org/FreeReturn" : "https://schema.org/ReturnShippingFees",
  };
}

export type DayOfWeek = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday" | "Sunday";
export const EVERY_DAY: readonly DayOfWeek[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface StoreInput {
  /** The most specific type that fits (Google's local business guide): "ClothingStore" for clothes and accessories. */
  type?: "Store" | "ClothingStore";
  name: string;
  /** The page about this shop. */
  url: string;
  telephone?: string;
  address: PostalAddressInput;
  /** Regular hours in local time, 24-hour "HH:MM". */
  hours: readonly { days: readonly DayOfWeek[]; opens: string; closes: string }[];
  /** The brand the shop belongs to (the site's own Organization). */
  parent?: { name: string; url: string };
}

/** A physical shop (Google's local business markup): where it is and its regular opening hours. No ratings. */
export function storeJsonLd(input: StoreInput): JsonLd {
  for (const h of input.hours) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(h.opens) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(h.closes)) {
      throw new Error(`storeJsonLd: opening hours must be "HH:MM", got ${h.opens}-${h.closes}`);
    }
    if (h.days.length === 0) throw new Error("storeJsonLd: opening hours need at least one day");
  }
  return {
    "@context": "https://schema.org",
    "@type": input.type ?? "Store",
    name: input.name,
    url: input.url,
    ...(input.telephone ? { telephone: input.telephone } : {}),
    address: { "@type": "PostalAddress", ...input.address },
    openingHoursSpecification: input.hours.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: [...h.days], opens: h.opens, closes: h.closes })),
    ...(input.parent ? { parentOrganization: { "@type": "Organization", name: input.parent.name, url: input.parent.url } } : {}),
  };
}

export interface WebSiteInput {
  name: string;
  url: string;
  /** BCP 47 language of the site, e.g. "ar". */
  language: string;
  /** Other names of the site, which Google may show as the site name in results. */
  alternateName?: readonly string[];
}

/** WebSite data. No SearchAction: the site has no search page, and Google needs a real one. */
export function websiteJsonLd(input: WebSiteInput): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: input.name,
    ...(input.alternateName?.length ? { alternateName: [...input.alternateName] } : {}),
    url: input.url,
    inLanguage: input.language,
  };
}

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export function breadcrumbJsonLd(items: readonly BreadcrumbItem[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export interface ProductInput {
  name: string;
  description: string;
  url: string;
  images: readonly string[];
  sku: string;
  brand: string;
  /** Price in pounds (major units), e.g. 200. */
  price: number;
  currency: string;
  inStock: boolean;
  /**
   * Flat shipping rates for one item, in major units, to a country (ISO 3166-1 alpha-2), with the delivery time in
   * days as [min, max]: handling (order to courier) and transit (courier to customer). Google requires the delivery
   * time in every OfferShippingDetails, so a rate cannot be given without it.
   */
  shipping?: ReadonlyArray<ShippingOption>;
  /** Return window in days from delivery, for a country; freeReturn = the shop pays the return shipping. */
  returnPolicy?: { country: string; days: number; freeReturn: boolean };
  /** The colour as shown on the page, e.g. "White". */
  color?: string;
  /** The material as stated on the page, e.g. "Vegan leather". Only what the product really is. */
  material?: string;
  /** Sold new (Offer itemCondition NewCondition). */
  isNew?: boolean;
  /** Measurements the shop has given, e.g. { name: "Width", value: 14, unitCode: "CMT" } (UN/CEFACT unit codes). */
  measurements?: ReadonlyArray<{ name: string; value: number; unitCode: string }>;
  /** The id shared by the colours of one design, so search engines see them as variants of one product. */
  groupId?: string;
  /** Warranty length in months (Offer warranty, WarrantyPromise). */
  warrantyMonths?: number;
  /** Manufacturer part number (the brand's own model number for its own products). */
  mpn?: string;
  /** The real barcode (GTIN-8/12/13/14), only when there is one. */
  gtin?: string;
  /** Who it is made for, as in the Merchant Center feed: "female" + adult (Google maps adult to 13+). */
  audience?: { gender: "female" | "male" | "unisex"; adult: boolean };
  /** The product's category, e.g. Google's "Clothing & Accessories > Accessories > Belts". */
  category?: string;
}

export interface ShippingOption {
  rate: number;
  country: string;
  handlingDays: readonly [number, number];
  transitDays: readonly [number, number];
}

const days = ([min, max]: readonly [number, number]) => ({ "@type": "QuantitativeValue", minValue: min, maxValue: max, unitCode: "DAY" });

function shippingJsonLd(s: ShippingOption, currency: string): JsonLd {
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: s.rate.toFixed(2), currency },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: s.country },
    deliveryTime: { "@type": "ShippingDeliveryTime", handlingTime: days(s.handlingDays), transitTime: days(s.transitDays) },
  };
}

export function productJsonLd(input: ProductInput): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    description: input.description,
    image: [...input.images],
    sku: input.sku,
    ...(input.mpn ? { mpn: input.mpn } : {}),
    ...(input.gtin ? { gtin: input.gtin } : {}),
    brand: { "@type": "Brand", name: input.brand },
    ...(input.color ? { color: input.color } : {}),
    ...(input.material ? { material: input.material } : {}),
    ...(input.groupId ? { inProductGroupWithID: input.groupId } : {}),
    ...(input.category ? { category: input.category } : {}),
    ...(input.audience ? { audience: audienceJsonLd(input.audience) } : {}),
    ...(input.measurements?.length
      ? { additionalProperty: input.measurements.map((m) => ({ "@type": "PropertyValue", name: m.name, value: m.value, unitCode: m.unitCode })) }
      : {}),
    offers: {
      "@type": "Offer",
      url: input.url,
      price: input.price.toFixed(2),
      priceCurrency: input.currency,
      ...(input.isNew ? { itemCondition: "https://schema.org/NewCondition" } : {}),
      ...(input.warrantyMonths
        ? { warranty: { "@type": "WarrantyPromise", durationOfWarranty: { "@type": "QuantitativeValue", value: input.warrantyMonths, unitCode: "MON" } } }
        : {}),
      availability: input.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      ...(input.shipping?.length
        ? {
            shippingDetails: input.shipping.map((s) => shippingJsonLd(s, input.currency)),
          }
        : {}),
      ...(input.returnPolicy
        ? {
            hasMerchantReturnPolicy: {
              ...returnPolicyJsonLd(input.returnPolicy),
            },
          }
        : {}),
    },
  };
}

/** What can change between the variants of a product group (the values Google supports in `variesBy`). */
export type VariesBy = "color" | "size" | "material" | "pattern" | "suggestedAge" | "suggestedGender";

export interface ProductGroupInput {
  /** The group's name, shared by its variants (e.g. the design); each variant has its own, more specific name. */
  name: string;
  description: string;
  /** The group's id (the parent SKU), the same on every variant page. */
  groupId: string;
  brand: string;
  variesBy: readonly VariesBy[];
  /** Shared by every variant: stated once on the group. */
  material?: string;
  audience?: ProductInput["audience"];
  category?: string;
  /** The variant this page shows, in full, with its own offer and page address. */
  variant: ProductInput & { pattern?: string };
  /** The addresses of the group's other variants. Each has its own page, which describes it in full. */
  otherVariantUrls: readonly string[];
}

/**
 * Google's product variant markup for a site where every variant has its own page (multi-page): each variant page
 * repeats the whole ProductGroup, describes its own variant in full under `hasVariant`, and names the other variants
 * by their page address only. The group has no `url` of its own (no single page stands for it). Brand, material,
 * audience and category are stated once on the group, not on the variant.
 */
export function productGroupJsonLd(input: ProductGroupInput): JsonLd {
  // What the group states once is left off the variant (Google: brand, material and audience on the ProductGroup).
  const variant: JsonLd = { ...productJsonLd(input.variant) };
  for (const key of ["@context", "brand", "material", "audience", "category", "inProductGroupWithID"]) delete variant[key];
  if (input.variant.pattern) variant["pattern"] = input.variant.pattern;
  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: input.name,
    description: input.description,
    productGroupID: input.groupId,
    variesBy: input.variesBy.map((v) => `https://schema.org/${v}`),
    brand: { "@type": "Brand", name: input.brand },
    ...(input.material ? { material: input.material } : {}),
    ...(input.category ? { category: input.category } : {}),
    ...(input.audience ? { audience: audienceJsonLd(input.audience) } : {}),
    hasVariant: [variant, ...input.otherVariantUrls.map((url) => ({ url }))],
  };
}

function audienceJsonLd(a: NonNullable<ProductInput["audience"]>): JsonLd {
  return {
    "@type": "PeopleAudience",
    suggestedGender: a.gender,
    ...(a.adult ? { suggestedAge: { "@type": "QuantitativeValue", minValue: 13, unitCode: "ANN" } } : {}),
  };
}

export interface ListedProduct {
  name: string;
  description: string;
  /** Absolute URL of the product page. */
  url: string;
  /** Absolute URL of the product photo. */
  image: string;
  brand: string;
  /** Price in pounds (major units). */
  price: number;
  currency: string;
}

/** What is the same for every product of a list: how it is delivered and returned. */
export interface ListedTerms {
  shipping?: readonly ShippingOption[];
  returnPolicy?: ProductInput["returnPolicy"];
}

/**
 * The products shown on a listing page (a design or all belts), in page order: an ItemList whose items are Products
 * with an offer (Google's product carousel format for category pages; Ahrefs reports listing pages without it). Search
 * Console reads each one as a merchant listing, so it carries the description, delivery and returns too.
 * Pages list in-stock belts only, so every offer is InStock; the site Worker removes sold-out belts (withoutListed).
 */
export function productListJsonLd(items: readonly ListedProduct[], terms: ListedTerms = {}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Product",
        name: p.name,
        description: p.description,
        url: p.url,
        image: [p.image],
        brand: { "@type": "Brand", name: p.brand },
        offers: {
          "@type": "Offer",
          url: p.url,
          price: p.price.toFixed(2),
          priceCurrency: p.currency,
          availability: "https://schema.org/InStock",
          ...(terms.shipping?.length ? { shippingDetails: terms.shipping.map((s) => shippingJsonLd(s, p.currency)) } : {}),
          ...(terms.returnPolicy ? { hasMerchantReturnPolicy: returnPolicyJsonLd(terms.returnPolicy) } : {}),
        },
      },
    })),
  };
}

/** The same list without the products whose URL `drop` matches, numbered again from 1. Anything else is returned as given. */
export function withoutListed(data: JsonLd, drop: (url: string) => boolean): JsonLd {
  if (data["@type"] !== "ItemList" || !Array.isArray(data["itemListElement"])) return data;
  const kept = (data["itemListElement"] as JsonLd[]).filter((el) => {
    const item = el["item"] as JsonLd | undefined;
    return !(typeof item?.["url"] === "string" && drop(item["url"]));
  });
  return { ...data, itemListElement: kept.map((el, i) => ({ ...el, position: i + 1 })) };
}

/**
 * FAQPage for a page that shows these questions and answers as visible text (answers in plain text). Google shows FAQ
 * rich results only for a few kinds of sites, but search engines and AI answers still read the questions this way.
 */
export function faqPageJsonLd(items: ReadonlyArray<{ question: string; answer: string }>, url: string): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    url,
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.question, acceptedAnswer: { "@type": "Answer", text: i.answer } })),
  };
}

export interface VideoInput {
  name: string;
  description: string;
  /** Absolute URL of the poster image. */
  thumbnailUrl: string;
  /** Absolute URL of the video file. */
  contentUrl: string;
  /** The day the film was first published on the site (YYYY-MM-DD). */
  uploadDate: string;
  /** Length in whole seconds. */
  seconds: number;
}

/** VideoObject for a short film shown on a page (Google video results need name, thumbnail and upload date). */
export function videoJsonLd(input: VideoInput): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: input.name,
    description: input.description,
    thumbnailUrl: [input.thumbnailUrl],
    contentUrl: input.contentUrl,
    uploadDate: input.uploadDate,
    duration: `PT${Math.max(1, Math.round(input.seconds))}S`,
  };
}

export interface ServiceInput {
  name: string;
  description: string;
  url: string;
  /** What kind of service it is, in a few words. */
  serviceType: string;
  /** The business that provides it (the same name as the Organization). */
  provider: { name: string; url: string };
  /** Cities where it is offered; left out when the business has not said. */
  areaServed?: readonly string[];
}

/** A service the business offers in person (no price: it is agreed with each customer). */
export function serviceJsonLd(input: ServiceInput): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: input.name,
    description: input.description,
    url: input.url,
    serviceType: input.serviceType,
    provider: { "@type": "Organization", name: input.provider.name, url: input.provider.url },
    ...(input.areaServed?.length ? { areaServed: input.areaServed.map((name) => ({ "@type": "City", name })) } : {}),
  };
}

export interface ArticleInput {
  headline: string;
  description: string;
  url: string;
  images: readonly string[];
  datePublished: string;
  dateModified?: string;
  authorName: string;
  /** Use "Organization" when the brand, not a named person, is the author. */
  authorType?: "Person" | "Organization";
  /** Absolute URL of a page about the author (Google asks for it to tell authors apart). */
  authorUrl?: string;
  publisherName: string;
  publisherLogo: string;
}

export function articleJsonLd(input: ArticleInput): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.headline,
    description: input.description,
    mainEntityOfPage: input.url,
    image: [...input.images],
    datePublished: input.datePublished,
    dateModified: input.dateModified ?? input.datePublished,
    author: { "@type": input.authorType ?? "Person", name: input.authorName, ...(input.authorUrl ? { url: input.authorUrl } : {}) },
    publisher: {
      "@type": "Organization",
      name: input.publisherName,
      logo: { "@type": "ImageObject", url: input.publisherLogo },
    },
  };
}

/**
 * Serialize for embedding inside <script type="application/ld+json">.
 * Escapes characters that could close the script tag or break the HTML parser.
 */
export function serializeJsonLd(data: JsonLd | readonly JsonLd[]): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(new RegExp(String.fromCharCode(0x2028), "g"), "\\u2028")
    .replace(new RegExp(String.fromCharCode(0x2029), "g"), "\\u2029");
}
