// The Cairo and Giza page (owner, 2026-12-06: "focus on Cairo and its upscale areas"; ADR 0022): one page for the
// city, not one per district (near-identical district pages are doorway pages under Google's spam policies). It says
// what is true only for Cairo and Giza: free pickup in Nasr City (place and time agreed with each customer, no address
// published) and the made-to-measure natural leather service (Cairo and Giza only, lib/natural-leather.ts), next to the
// delivery every governorate gets. Google Egypt suggests "محلات اكسسوارات في التجمع / الشيخ زايد / مصر الجديدة" and
// "accessories shop in cairo": there is no shop, so the page says so plainly and offers pickup and delivery instead.
// Fees, days and the free-delivery threshold come from @platform/commerce and site.ts, never typed here.
import { PIASTERS_PER_EGP, SHIPPING } from "@platform/commerce";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";

/** The page's path in English; Arabic adds /ar (langPath). Permanent. */
export const CAIRO_PATH = "/cairo/";

const fee = (p: number) => p / PIASTERS_PER_EGP;
const d = site.deliveryDays;

/** The districts named on the page: the big and upscale areas customers write from, then "every area". */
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
    title: "أحزمة وسط في القاهرة والجيزة | توصيل واستلام | فيكونا",
    description: "أحزمة وسط حريمي بتوصيل لكل مناطق القاهرة والجيزة، من التجمع والشيخ زايد للمعادي والزمالك ومصر الجديدة، أو استلام من مدينة نصر، وتفصيل جلد طبيعي على مقاسك.",
    lead: `من التجمع الخامس والشيخ زايد للمعادي والزمالك ومصر الجديدة: أحزمة الوسط بتوصل لحد باب البيت خلال ${d} أيام عمل، أو تستلميها بنفسك من مدينة نصر. وفي القاهرة والجيزة بس، نفصّل حزام الوسط من الجلد الطبيعي على مقاسك.`,
    waysTitle: "تستلمي حزامك إزاي",
    ways: [
      { t: "توصيل لحد البيت", d: `لكل مناطق القاهرة والجيزة خلال ${d} أيام عمل من تأكيد الطلب. الشحن ${fee(SHIPPING.standard)} جنيه، ومجاني للطلبات من ${fee(SHIPPING.freeOver)} جنيه.` },
      { t: "توصيل سريع", d: `بـ ${fee(SHIPPING.express)} جنيه، ونتفق معاكي على ميعاد التوصيل لما نأكد الطلب.` },
      { t: "استلام من مدينة نصر", d: "مجانًا: اختاري الاستلام وإنتِ بتطلبي، ونتصل بيكي نتفق على المكان والميعاد." },
      { t: "تفصيل جلد طبيعي على مقاسك", d: "تقابلك واحدة من فريق فيكونا في القاهرة أو الجيزة، تاخد مقاسك وتوريكي الجلود، ونتفق على التصميم والسعر قبل ما نبدأ." },
    ],
    areasTitle: "بنوصّل فين",
    areasNote: "وكل مناطق القاهرة والجيزة، وباقي محافظات مصر كمان.",
    cairoLabel: "القاهرة",
    gizaLabel: "الجيزة",
    designsTitle: "تصميمات أحزمة الوسط",
    faqTitle: "أسئلة أهل القاهرة والجيزة",
    faq: [
      { q: "عندكم محل في القاهرة؟", a: "مفيش محل للعرض: بنبيع على الموقع وبنوصّل لكل مناطق القاهرة والجيزة. ولو حابة تشوفي الحزام بعينك، اختاري الاستلام من مدينة نصر ونتفق على ميعاد." },
      { q: "التوصيل للتجمع أو الشيخ زايد بياخد قد إيه؟", a: `زي كل المناطق: خلال ${d} أيام عمل من تأكيد الطلب. ولو مستعجلة، التوصيل السريع ميعاده بنتفق عليه معاكي.` },
      { q: "الدفع إزاي؟", a: "كاش عند الاستلام، أو بالكارت أو PayPal على الموقع." },
      { q: "لو الحزام مناسبنيش؟", a: `تقدري ترجعيه خلال ${site.returnDays} يوم من الاستلام.` },
      { q: "بتعملوا حزام جلد طبيعي على المقاس؟", a: "أيوه، في القاهرة والجيزة بس: نقابلك وناخد مقاسك ونتفق على التصميم والسعر. أحزمتنا الجاهزة من جلد PU مستورد." },
    ],
    leatherLink: "تفاصيل التفصيل من الجلد الطبيعي",
    cta: "اسألينا على واتساب",
    whatsapp: "أهلاً فيكونا، أنا من القاهرة/الجيزة ومنطقتي: …",
  },
  en: {
    name: "Cairo and Giza",
    h1: "Waist belts in Cairo and Giza",
    title: "Waist belts in Cairo and Giza: delivery and pickup | Vicuna",
    description: "Women's waist belts delivered across Cairo and Giza, from New Cairo and Sheikh Zayed to Maadi and Zamalek, pickup in Nasr City, and natural leather to measure.",
    lead: `From the Fifth Settlement and Sheikh Zayed to Maadi, Zamalek and Heliopolis: our waist belts reach your door within ${d} working days, or you can collect them yourself in Nasr City. And in Cairo and Giza only, we make natural leather waist belts to your size.`,
    waysTitle: "How to get your belt",
    ways: [
      { t: "Delivery to your door", d: `To every area of Cairo and Giza within ${d} working days of confirming the order. Delivery is EGP ${fee(SHIPPING.standard)}, free on orders of EGP ${fee(SHIPPING.freeOver)} or more.` },
      { t: "Express delivery", d: `EGP ${fee(SHIPPING.express)}, on a date we agree with you when we confirm the order.` },
      { t: "Pickup in Nasr City", d: "Free: choose pickup when you order, and we call you to agree the place and time." },
      { t: "Natural leather made to your size", d: "A member of the Vicuna team meets you in Cairo or Giza, takes your measurements and shows you the leathers, and we agree on the design and price before we start." },
    ],
    areasTitle: "Where we deliver",
    areasNote: "And every other area of Cairo and Giza, and every governorate of Egypt.",
    cairoLabel: "Cairo",
    gizaLabel: "Giza",
    designsTitle: "Waist belt designs",
    faqTitle: "Questions from Cairo and Giza",
    faq: [
      { q: "Do you have a shop in Cairo?", a: "There is no showroom: we sell on this website and deliver to every area of Cairo and Giza. If you would like to see your belt first, choose pickup in Nasr City and we agree on a time." },
      { q: "How long does delivery to New Cairo or Sheikh Zayed take?", a: `The same as everywhere: within ${d} working days of confirming the order. In a hurry? Express delivery comes on a date we agree with you.` },
      { q: "How can I pay?", a: "Cash on delivery, or by card or PayPal on the website." },
      { q: "What if the belt does not suit me?", a: `You can return it within ${site.returnDays} days of receiving it.` },
      { q: "Do you make natural leather belts to measure?", a: "Yes, in Cairo and Giza only: we meet you, take your measurements and agree on the design and price. Our ready-made belts are imported PU leather." },
    ],
    leatherLink: "About natural leather made to measure",
    cta: "Ask us on WhatsApp",
    whatsapp: "Hello Vicuna, I am in Cairo/Giza, my area is: …",
  },
};
