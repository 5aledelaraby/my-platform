// Store-wide facts for the website. Change here, rebuild, every page follows.
export const site = {
  url: "https://vicuna-eg.com",
  nameAr: "فيكونا",
  nameEn: "Vicuna",
  email: "info@vicuna-eg.com",
  /** WhatsApp and phone hours (Cairo time), shown on the contact page. */
  supportHours: { ar: "من 10 صباحًا حتى 10 مساءً بتوقيت القاهرة", en: "10 am to 10 pm, Cairo time" },
  /** Orders, returns and exchanges. */
  supportEmail: "support@vicuna-eg.com",
  whatsappDisplay: "01221988192",
  whatsappInternational: "201221988192",
  legalNameAr: "فيكونا للتجارة العامة والتصميمات",
  legalNameEn: "Vicuna for General Trading & Designs",
  legalFormAr: "شركة ذات مسئولية محدودة",
  legalFormEn: "limited liability company",
  commercialRegister: "196463",
  /** Tax registration number (Consumer Protection Law 181/2018, Art. 37). Shown on the terms page once set. */
  taxNumber: "704-112-639",
  addressAr: "21 شارع عباس العقاد، مدينة نصر، القاهرة 11371",
  addressEn: "21 Abbas El Akkad street, Nasr City, Cairo 11371, Egypt",
  /**
   * The shop's regular hours (owner, 2026-12-06: every day, 9 am to 10 pm), Cairo time: shown wherever the shop is
   * named and in the Cairo page's Store data. Keep in step with the Google Business Profile.
   */
  shopHours: { opens: "09:00", closes: "22:00", ar: "يوميًا من 9 صباحًا حتى 10 مساءً", en: "every day, 9 am to 10 pm" },
  /** The same address split for structured data (Organization). Keep in step with addressAr/addressEn. */
  addressParts: { streetAddress: "21 Abbas El Akkad street", addressLocality: "Nasr City", addressRegion: "Cairo", postalCode: "11371", addressCountry: "EG" },
  refundDays: 7,
  deliveryDays: 3,
  /**
   * The same promise split as Google asks for it (product structured data, deliveryTime), in working days [min, max]:
   * handing the order to the courier, then the courier's trip. The two maximums add up to deliveryDays. Merchant Center
   * (Shipping and returns, standard service) must show the same handling and transit times (owner, 2026-11-10).
   */
  handlingDays: [0, 1] as const,
  transitDays: [1, 2] as const,
  returnDays: 14,
  /** Warranty against manufacturing defects, in months from delivery (owner, 2026-11-16: one year). */
  warrantyMonths: 12,
  /** Days from delivery to report a defect or a wrong item (Law 181/2018, Art. 21). */
  defectDays: 30,
  /** With no agreed date, an order not delivered within this many days may be cancelled at no cost (Art. 40). */
  lateDeliveryDays: 30,
  /** Egyptian Consumer Protection Agency. */
  consumerAgency: { hotline: "19588", url: "https://cpa.gov.eg" },
  /** Date the policy pages last changed (YYYY-MM-DD). Update with every change to src/policies. */
  policiesUpdated: "2026-12-06",
  maxWeightKg: 90,
  /** Every name the brand is searched by (structured data alternateName, so Google ties them to this site). */
  brandNames: ["Vicuna", "Vicuna Designs", "فيكونا", "فيكونا ديزاينز"],
  /** One plain sentence on what Vicuna is, for the brand's structured data on the home pages (search engines, AI answers). */
  // Owner (2026-11-16): no "Egyptian brand" wording; genuine and vegan leather belts; Vicuna imports its leathers, and its belts are made in Egypt or
  // abroad (some are bought ready-made from importers). The belts in the store stay vegan leather in their own data.
  descriptionEn: "Vicuna is a women's fashion accessories brand specializing in waist belts in genuine leather and vegan leather. We import our leathers ourselves, choosing high-quality materials made to international standards, and our belts are made in Egypt and abroad.",
  descriptionAr: "فيكونا براند للإكسسوارات الحريمي، متخصص في أحزمة الخصر من الجلد الطبيعي والجلد الصناعي. نستورد جلودنا بأنفسنا ونختارها من خامات عالية الجودة بمعايير عالمية، وتُصنع أحزمتنا في مصر وخارجها.",
  social: [
    { label: "TikTok", href: "https://www.tiktok.com/@elaraby_khaled" },
    // The profiles' final addresses: the old forms redirect (Snapchat /add/... -> /@..., Instagram adds the slash),
    // which SEO crawlers report on every page as "links to redirect".
    { label: "Instagram", href: "https://www.instagram.com/5aled.elaraby/" },
    { label: "Snapchat", href: "https://www.snapchat.com/@khaled-elaraby" },
  ],
} as const;

/**
 * Analytics and ad tags. Public IDs (not secrets). Empty = not loaded. They load from the first page unless the visitor
 * turned them off in "Cookie settings" (Consent.astro); the cookie and privacy policies list every tag here.
 */
export const tracking = {
  ga4: "G-PD8H3JF2WR",
  meta: "2311877842998870",
  tiktok: "",
  snapchat: "68610bce-a5fc-4a69-bfb2-c5623a18b560",
} as const;

/**
 * A WhatsApp chat with the business number, with an optional first message. This is the address a wa.me link redirects
 * to, linked directly so the pages carry no link to a redirect (Ahrefs "Page has links to redirect", 2026-11-10); it
 * opens the same chat in the app or on the web. (The thank-you page keeps wa.me: its script adds the order number.)
 */
export function whatsappUrl(text?: string): string {
  const message = text ? `text=${encodeURIComponent(text)}` : "text";
  return `https://api.whatsapp.com/send/?phone=${site.whatsappInternational}&${message}&type=phone_number&app_absent=0`;
}

export type Lang = "ar" | "en";

/** The Arabic site lives under this prefix (owner, 2026-10-23, ADR 0017); English stays at the root (ADR 0015). */
export const AR_PREFIX = "/ar";

/**
 * The address of `path` (site-relative, starting with "/") in `lang`: English at the root, Arabic under /ar/. Only the
 * store pages and the journal's index exist in both languages (see `otherLanguagePath`); most policy pages are shared.
 */
export function langPath(lang: Lang, path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  return lang === "ar" ? `${AR_PREFIX}${p}` : p;
}

/** Pages that exist in English and Arabic. Everything else (policies, single guides, files) is one page for both. */
const TRANSLATED = ["/about/", "/contact/", "/faq/", "/favorites/", "/thanks/", "/review/", "/collections/vicuna-belts/", "/wholesale/", "/cairo/", "/shipping/", "/returns/"];

/**
 * The same page in the other language, for the language switch and hreflang: Arabic pages sit under /ar/, English ones
 * at the root. null for a page that has only one version (policies, 404) and for a guide, which names its own pair.
 */
export function otherLanguagePath(pathname: string): { lang: Lang; path: string } | null {
  const arabic = pathname === AR_PREFIX || pathname.startsWith(`${AR_PREFIX}/`);
  const base = arabic ? pathname.slice(AR_PREFIX.length) || "/" : pathname;
  if (base !== "/" && base !== JOURNAL_PATH && !TRANSLATED.some((t) => base.startsWith(t))) return null;
  return arabic ? { lang: "en", path: base } : { lang: "ar", path: langPath("ar", base) };
}

/** The journal: its English index, and the folder every guide lives in, in either language (lib/articles.ts). */
export const JOURNAL_PATH = "/journal/style-guides/";
/** The index of the guides in `lang` (ADR 0028). */
export const journalPath = (lang: Lang): string => langPath(lang, JOURNAL_PATH);
