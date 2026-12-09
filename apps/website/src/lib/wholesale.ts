// The wholesale page (owner, 2026-11-26: "add pages that say I sell wholesale"; ADR 0020). Google Egypt suggests
// "اكسسوارات حريمي جملة", "اكسسوارات بنات جملة", "جملة اكسسوارات نسائية", "موردين اكسسوارات نسائية", "مصنع احزمة".
// Only what the owner said is written here: Vicuna imports its leathers, has a factory, its belts are made in Egypt
// and abroad, custom sizes are made on request, and wholesale buyers write to info@ (or WhatsApp, like every other
// question). No wholesale price, minimum quantity, discount or delivery time: buyers ask, and the owner answers.
import type { Lang } from "../site.ts";

/** The page's path in English; Arabic adds /ar (langPath). Permanent. */
export const WHOLESALE_PATH = "/wholesale/";

export interface WholesaleText {
  /** Short name for breadcrumbs and the footer. */
  name: string;
  h1: string;
  /** Page title, at most 60 characters. */
  title: string;
  /** Meta description, 100 to 160 characters. */
  description: string;
  lead: string;
  whyTitle: string;
  why: readonly string[];
  designsTitle: string;
  stepsTitle: string;
  steps: readonly { t: string; d: string }[];
  cta: string;
  email: string;
  /** The WhatsApp message the button starts with. */
  whatsapp: string;
}

export const wholesale: Record<Lang, WholesaleText> = {
  ar: {
    name: "الجملة",
    h1: "أحزمة وسط حريمي بالجملة",
    title: "أحزمة حريمي جملة | اكسسوارات حريمي بسعر الجملة | فيكونا",
    description: "أحزمة وسط حريمي بالجملة لمحلات الإكسسوارات والبوتيكات والبيع أونلاين: خمسة تصميمات بألوان كثيرة من جلد مستورد، ومقاسات خاصة حسب الطلب. اطلبوا أسعار الجملة.",
    lead: "نبيع أحزمة الخصر بالجملة لمحلات الإكسسوارات الحريمي والبوتيكات ومحلات الفساتين والسواريه، وللبيع أونلاين. راسلونا بالتصميمات والألوان والكميات، ونرد عليكم بأسعار الجملة.",
    whyTitle: "لماذا فيكونا",
    why: [
      "نستورد جلودنا بأنفسنا ونختارها من خامات عالية الجودة بمعايير عالمية، وعندنا مصنع، وأحزمتنا تُصنع في مصر وخارجها.",
      "خمسة تصميمات بألوان كثيرة: عريض برباط عريض، عريض برباط رفيع، دانتيل، كشكشة بأستك، وبنقشة مميزة.",
      "مقاس واحد لكل تصميم يناسب مقاسات كثيرة، لأن الرباط يُضبط على الخصر والكشكشة بداخلها أستك.",
      "مقاسات خاصة حسب الطلب.",
    ],
    designsTitle: "التصميمات",
    stepsTitle: "كيف تطلبون بالجملة",
    steps: [
      { t: "اختاروا التصميمات والألوان", d: "من صفحات أحزمة الخصر على الموقع، فكل لون له صفحة وصور." },
      { t: "راسلونا بطلبكم", d: "على واتساب أو بالبريد: التصميمات والألوان والكمية من كل لون، واسم المحل أو الصفحة." },
      { t: "نرسل لكم أسعار الجملة", d: "نرد عليكم بالأسعار وكل التفاصيل." },
      { t: "نتفق على الدفع والتوصيل", d: "نتفق معًا على طريقة الدفع والتوصيل قبل التنفيذ." },
    ],
    cta: "اطلبوا أسعار الجملة على واتساب",
    email: "أو راسلونا على",
    whatsapp: "أهلاً فيكونا، أرغب في طلب أحزمة وسط بالجملة. اسم المحل أو الصفحة: … التصميمات والألوان والكميات: …",
  },
  en: {
    name: "Wholesale",
    h1: "Wholesale women's waist belts",
    title: "Wholesale women's belts and accessories in Egypt | Vicuna",
    description: "Wholesale women's waist belts for accessory shops, boutiques and online sellers: five designs in many colours, imported vegan leather, custom sizes on request.",
    lead: "We sell our waist belts wholesale to women's accessory shops, boutiques, dress and evening wear shops, and online sellers. Send us the designs, colours and quantities, and we reply with our wholesale prices.",
    whyTitle: "Why Vicuna",
    why: [
      "We import our leathers ourselves, chosen from high-quality materials made to international standards; we have our own factory, and our belts are made in Egypt and abroad.",
      "Five designs in many colours: wide tie, thin tie, lace, ruffle with elastic, and signature pattern.",
      "One size per design fits many sizes, because the tie adjusts to the waist and the ruffle has elastic inside.",
      "Custom sizes on request.",
    ],
    designsTitle: "The designs",
    stepsTitle: "How to order wholesale",
    steps: [
      { t: "Choose designs and colours", d: "From the waist belt pages on this site: every colour has its own page and photos." },
      { t: "Send us your order", d: "On WhatsApp or by email: the designs, colours and quantity of each colour, and your shop or page name." },
      { t: "We send our wholesale prices", d: "We reply with the prices and every detail." },
      { t: "We agree on payment and delivery", d: "We agree together on payment and delivery before we start." },
    ],
    cta: "Ask for wholesale prices on WhatsApp",
    email: "or email us at",
    whatsapp: "Hello Vicuna, I would like to order waist belts wholesale. Shop or page name: … Designs, colours and quantities: …",
  },
};
