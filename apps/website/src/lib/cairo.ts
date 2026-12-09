// The Cairo and Giza page (owner, 2026-12-06: "focus on Cairo and its upscale areas"; ADR 0022): one page for the
// city, not one per district (near-identical district pages are doorway pages under Google's spam policies). It says
// what is true only for Cairo and Giza (owner, 2026-12-06): express delivery arrives the next day after the order is
// confirmed, with no cut-off time, in the districts of AREAS; the shop is the office in Nasr City (site.addressAr/En),
// open on fixed hours, where orders can also be collected free; and the made-to-measure natural leather service
// (Cairo and Giza only, lib/natural-leather.ts). Standard delivery is the same as for every governorate.
// Fees, days and the free-delivery threshold come from @platform/commerce and site.ts, never typed here.
import { PIASTERS_PER_EGP, SHIPPING } from "@platform/commerce";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";

/** The page's path in English; Arabic adds /ar (langPath). Permanent. */
export const CAIRO_PATH = "/cairo/";

const fee = (p: number) => p / PIASTERS_PER_EGP;
const d = site.deliveryDays;

/** The districts where express delivery arrives the next day (owner, 2026-12-06), named once on the page. */
export const AREAS: Record<Lang, { cairo: readonly string[]; giza: readonly string[] }> = {
  ar: {
    cairo: ["مدينة نصر", "مصر الجديدة", "التجمع الخامس", "القاهرة الجديدة", "الرحاب", "مدينتي", "الشروق", "العاصمة الإدارية", "المعادي", "الزمالك", "جاردن سيتي", "المقطم"],
    giza: ["الشيخ زايد", "6 أكتوبر", "المهندسين", "الدقي", "العجوزة", "الهرم"],
  },
  en: {
    cairo: ["Nasr City", "Heliopolis", "Fifth Settlement", "New Cairo", "El Rehab", "Madinaty", "El Shorouk", "the New Administrative Capital", "Maadi", "Zamalek", "Garden City", "Mokattam"],
    giza: ["Sheikh Zayed", "6th of October", "Mohandessin", "Dokki", "Agouza", "Haram"],
  },
};

export interface CairoText {
  name: string;
  h1: string;
  /** Page title, at most 60 characters. */
  title: string;
  /** Meta description, 100 to 160 characters. */
  description: string;
  lead: string;
  waysTitle: string;
  ways: readonly { t: string; d: string }[];
  areasTitle: string;
  areasNote: string;
  cairoLabel: string;
  gizaLabel: string;
  designsTitle: string;
  faqTitle: string;
  faq: readonly { q: string; a: string }[];
  leatherLink: string;
  cta: string;
  whatsapp: string;
}

export const cairo: Record<Lang, CairoText> = {
  ar: {
    name: "القاهرة والجيزة",
    h1: "أحزمة وسط في القاهرة والجيزة",
    title: "أحزمة وسط في القاهرة والجيزة | توصيل تاني يوم | فيكونا",
    description: "أحزمة وسط حريمي في القاهرة والجيزة: توصيل تاني يوم للتجمع والشيخ زايد والمعادي والزمالك ومصر الجديدة، ومحلنا في مدينة نصر، وتفصيل جلد طبيعي على مقاسك.",
    lead: `من التجمع الخامس والشيخ زايد للمعادي والزمالك ومصر الجديدة: حزام الوسط يوصلك تاني يوم بالتوصيل السريع، أو خلال ${d} أيام عمل بالشحن العادي. ومحلنا في مدينة نصر لو حابة تشوفي الأحزمة بنفسك. وفي القاهرة والجيزة بس، نفصّل حزام الوسط من الجلد الطبيعي على مقاسك.`,
    waysTitle: "تستلمي حزامك إزاي",
    ways: [
      { t: "توصيل سريع تاني يوم", d: `بـ ${fee(SHIPPING.express)} جنيه: يوصلك تاني يوم من تأكيد الطلب في كل المناطق اللي تحت.` },
      { t: "توصيل عادي لحد البيت", d: `لكل مناطق القاهرة والجيزة خلال ${d} أيام عمل من تأكيد الطلب. الشحن ${fee(SHIPPING.standard)} جنيه، ومجاني للطلبات من ${fee(SHIPPING.freeOver)} جنيه.` },
      { t: "محلنا في مدينة نصر", d: `${site.addressAr}، مفتوح ${site.shopHours.ar}. تعالي شوفي الأحزمة واشتري، أو اطلبي من الموقع واختاري الاستلام من المحل مجانًا، ونكلمك لما طلبك يجهز.` },
      { t: "تفصيل جلد طبيعي على مقاسك", d: "تقابلك واحدة من فريق فيكونا في القاهرة أو الجيزة، تاخد مقاسك وتوريكي الجلود، ونتفق على التصميم والسعر قبل ما نبدأ." },
    ],
    areasTitle: "التوصيل تاني يوم للمناطق دي",
    areasNote: `وباقي مناطق القاهرة والجيزة وكل محافظات مصر خلال ${d} أيام عمل.`,
    cairoLabel: "القاهرة",
    gizaLabel: "الجيزة",
    designsTitle: "تصميمات أحزمة الوسط",
    faqTitle: "أسئلة أهل القاهرة والجيزة",
    faq: [
      { q: "عندكم محل في القاهرة؟", a: `أيوه، محلنا في ${site.addressAr}، مفتوح ${site.shopHours.ar}. تقدري تيجي تشوفي الأحزمة وتشتري، أو تطلبي من الموقع ونوصّلك لحد البيت.` },
      { q: "التوصيل للتجمع أو الشيخ زايد بياخد قد إيه؟", a: `بالتوصيل السريع (${fee(SHIPPING.express)} جنيه) يوصلك تاني يوم من تأكيد الطلب، وبالشحن العادي خلال ${d} أيام عمل.` },
      { q: "الدفع إزاي؟", a: "كاش عند الاستلام، أو بالكارت أو PayPal على الموقع." },
      { q: "لو الحزام مناسبنيش؟", a: `تقدري ترجعيه خلال ${site.returnDays} يوم من الاستلام.` },
      { q: "بتعملوا حزام جلد طبيعي على المقاس؟", a: "أيوه، في القاهرة والجيزة بس: نقابلك وناخد مقاسك ونتفق على التصميم والسعر. أحزمتنا الجاهزة من جلد مستورد مش طبيعي." },
    ],
    leatherLink: "تفاصيل التفصيل من الجلد الطبيعي",
    cta: "اسألينا على واتساب",
    whatsapp: "أهلاً فيكونا، أنا من القاهرة/الجيزة ومنطقتي: …",
  },
  en: {
    name: "Cairo and Giza",
    h1: "Waist belts in Cairo and Giza",
    title: "Waist belts in Cairo and Giza: next-day delivery | Vicuna",
    description: "Women's waist belts in Cairo and Giza: next-day delivery to New Cairo, Sheikh Zayed, Maadi and Zamalek, our shop in Nasr City, and natural leather to measure.",
    lead: `From the Fifth Settlement and Sheikh Zayed to Maadi, Zamalek and Heliopolis: your waist belt arrives the next day with express delivery, or within ${d} working days with standard delivery. Our shop is in Nasr City if you would like to see the belts yourself. And in Cairo and Giza only, we make natural leather waist belts to your size.`,
    waysTitle: "How to get your belt",
    ways: [
      { t: "Next-day express delivery", d: `EGP ${fee(SHIPPING.express)}: it arrives the day after we confirm the order, in every area listed below.` },
      { t: "Standard delivery to your door", d: `To every area of Cairo and Giza within ${d} working days of confirming the order. Delivery is EGP ${fee(SHIPPING.standard)}, free on orders of EGP ${fee(SHIPPING.freeOver)} or more.` },
      { t: "Our shop in Nasr City", d: `${site.addressEn}, open ${site.shopHours.en}. Come and see the belts and buy, or order on the website and choose free pickup from the shop; we call you when your order is ready.` },
      { t: "Natural leather made to your size", d: "A member of the Vicuna team meets you in Cairo or Giza, takes your measurements and shows you the leathers, and we agree on the design and price before we start." },
    ],
    areasTitle: "Next-day delivery to these areas",
    areasNote: `Every other area of Cairo and Giza, and every governorate of Egypt, within ${d} working days.`,
    cairoLabel: "Cairo",
    gizaLabel: "Giza",
    designsTitle: "Waist belt designs",
    faqTitle: "Questions from Cairo and Giza",
    faq: [
      { q: "Do you have a shop in Cairo?", a: `Yes, our shop is at ${site.addressEn}, open ${site.shopHours.en}. Come and see the belts and buy there, or order on the website and we deliver to your door.` },
      { q: "How long does delivery to New Cairo or Sheikh Zayed take?", a: `With express delivery (EGP ${fee(SHIPPING.express)}) it arrives the day after we confirm the order; with standard delivery, within ${d} working days.` },
      { q: "How can I pay?", a: "Cash on delivery, or by card or PayPal on the website." },
      { q: "What if the belt does not suit me?", a: `You can return it within ${site.returnDays} days of receiving it.` },
      { q: "Do you make natural leather belts to measure?", a: "Yes, in Cairo and Giza only: we meet you, take your measurements and agree on the design and price. Our ready-made belts are imported vegan leather." },
    ],
    leatherLink: "About natural leather made to measure",
    cta: "Ask us on WhatsApp",
    whatsapp: "Hello Vicuna, I am in Cairo/Giza, my area is: …",
  },
};
