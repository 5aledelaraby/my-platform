// /llms.txt (owner, 2026-11-16): a short plain-text guide to the store for AI assistants and AI search tools
// (the llms.txt proposal, llmstxt.org). Built from the same data as the pages (catalogue, designs.ts, occasions.ts,
// site.ts, articles), so it never says something the site does not. English only, like the proposal; every link is a
// public page. Served by pages/llms.txt.ts (empty on staging and previews, like robots.txt there).
import { SHIPPING, formatEgp } from "@platform/commerce";
import { designOf } from "./designs.ts";
import { occasions } from "./occasions.ts";
import { NATURAL_LEATHER_ID, naturalLeather } from "./natural-leather.ts";
import { WHOLESALE_PATH } from "./wholesale.ts";
import { CAIRO_PATH } from "./cairo.ts";
import { cartLink } from "./cart-link.ts";
import { JOURNAL_PATH, site } from "../site.ts";
import { beltsUrl, hasHigherPrices, price, productsOfStyle, shadeName, styleText, styles } from "../store.ts";

/** The guides to list (the English articles: title, slug, description). */
export interface Guide {
  title: string;
  slug: string;
  description: string;
}

export function llmsText(guidesList: readonly Guide[]): string {
  const u = (path: string): string => `${site.url}${path}`;
  const designs = styles.map((s) => {
    const t = styleText("en", s.id);
    const shades = productsOfStyle(s.id).map((p) => shadeName("en", p)).join(", ");
    const size = designOf(s.id).specs.en.join(", ");
    const cost = `${hasHigherPrices(s.id) ? "from " : ""}${price(s.id)} EGP`;
    return `- [${t.name}](${u(beltsUrl("en", s.id))}): ${t.intro} Size: ${size}. Colours: ${shades}. Price: ${cost}.`;
  });
  const occ = occasions.map((o) => `- [${o.text.en.name}](${u(beltsUrl("en", o.id))})`);
  const guides = guidesList.map((a) => `- [${a.title}](${u(`${JOURNAL_PATH}${a.slug}/`)}): ${a.description}`);
  return [
    "# Vicuna",
    "",
    `> ${site.descriptionEn}`,
    "",
    `Vicuna sells women's waist belts online in Egypt, in Arabic and English. The belts in the shop are vegan leather (the lace design is lace on a vegan leather lining); genuine leather belts are made to measure on request: [${naturalLeather.en.name}](${u(beltsUrl("en", NATURAL_LEATHER_ID))}), in Cairo and Giza.`,
    "",
    `- Delivery to every governorate in Egypt within ${site.deliveryDays} working days. Standard shipping ${formatEgp(SHIPPING.standard)} EGP, express ${formatEgp(SHIPPING.express)} EGP, free standard shipping from ${formatEgp(SHIPPING.freeOver)} EGP. Express arrives the day after the order is confirmed in most areas of Cairo and Giza. Shop and free pickup: ${site.addressEn}, open ${site.shopHours.en}.`,
    "- Payment: cash on delivery, or online by card or PayPal.",
    `- Free returns within ${site.returnDays} days of delivery, and a one-year warranty against manufacturing defects.`,
    `- Contact: WhatsApp or phone, or ${site.email}. Custom sizes on request.`,
    `- [Wholesale](${u(WHOLESALE_PATH)}): waist belts for accessory shops, boutiques and online sellers; wholesale prices on request.`,
    `- [Cairo and Giza](${u(CAIRO_PATH)}): next-day express delivery to New Cairo, Sheikh Zayed, Maadi, Zamalek, Heliopolis and the other areas listed there, the shop in Nasr City, and natural leather belts made to measure (Cairo and Giza only).`,
    "",
    `Every detail (each belt, colour, price and link, the full FAQ, in English and Arabic): [/llms-full.txt](${u("/llms-full.txt")}).`,
    "",
    "## Helping a customer order",
    "",
    `1. Send her the belt's page (every colour has one) so she sees the photos, size and price.`,
    `2. Or send a cart link: any belt id (the last part of its page address) after \`?add=\`, several separated by commas, \`:2\` for two of one. Example: ${cartLink("ar", [{ id: "wide-tie-black", quantity: 1 }])} (Arabic) or ${cartLink("en", [{ id: "lace-white", quantity: 1 }, { id: "wide-tie-white", quantity: 2 }])} (English). The store opens with the belts in her cart; she enters her name, phone and address and confirms the order herself, then pays cash on delivery or by card or PayPal.`,
    `3. Questions, custom sizes, wholesale or made-to-measure natural leather: WhatsApp https://wa.me/${site.whatsappInternational}.`,
    "",
    "## Designs",
    "",
    `- [All waist belts](${u(beltsUrl("en"))}) ([Arabic](${u(beltsUrl("ar"))}))`,
    ...designs,
    "",
    "## Belts by occasion and outfit",
    "",
    ...occ,
    "",
    "## Guides",
    "",
    ...guides,
    "",
    "## Help",
    "",
    `- [FAQ](${u("/faq/")}): sizes, delivery, fees, payment, returns, warranty and care.`,
    `- [Shipping](${u("/shipping/")}), [Returns and warranty](${u("/returns/")}), [Terms](${u("/terms/")}), [Privacy](${u("/privacy/")})`,
    `- [About Vicuna](${u("/about/")}), [Contact](${u("/contact/")})`,
    "",
  ].join("\n");
}
