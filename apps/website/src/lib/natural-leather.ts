// The made-to-measure natural leather page (owner, 2026-11: natural leather only as belts made to the customer's size;
// a woman from the Vicuna team meets her in Cairo or Giza, takes her measurements, shows the leathers in person, and
// they agree the design and price; ADR 0019). People search "حزام جلد طبيعي حريمي", "تفصيل حزام جلد", "حزام تفصيل".
// It lives under the belts collection like the designs, belts and occasions, and shares their namespace. Only what
// the owner said is written here: no price, no delivery time, no other cities.
import type { Lang } from "../site.ts";

/** The page's id under the belts collection: /collections/vicuna-belts/natural-leather/. Permanent. */
export const NATURAL_LEATHER_ID = "natural-leather";

export interface NaturalLeatherText {
  /** Short name for breadcrumbs and the footer. */
  name: string;
  h1: string;
  /** Page title, at most 60 characters. */
  title: string;
  /** Meta description, 100 to 160 characters. */
  description: string;
  lead: string;
  stepsTitle: string;
  steps: readonly { t: string; d: string }[];
  compareTitle: string;
  compare: string;
  elsewhereTitle: string;
  elsewhere: string;
  cta: string;
  shop: string;
  /** The WhatsApp message the booking button starts with. */
  whatsapp: string;
}

export const naturalLeather: Record<Lang, NaturalLeatherText> = {
  ar: {
    name: "جلد طبيعي على مقاسكِ",
    h1: "حزام وسط من الجلد الطبيعي على مقاسكِ",
    title: "حزام وسط حريمي جلد طبيعي تفصيل على مقاسك | فيكونا",
    description: "حزام وسط حريمي من الجلد الطبيعي تفصيل على مقاسكِ تمامًا في القاهرة والجيزة: نقابلكِ لأخذ المقاس واختيار الجلد، ونتفق على التصميم والسعر قبل البدء.",
    lead: "في القاهرة والجيزة نفصّل حزام الوسط من الجلد الطبيعي على مقاسكِ: تقابلكِ واحدة من فريق فيكونا، تأخذ مقاسكِ بدقة وتعرض عليكِ الجلود، ونتفق معًا على التصميم والسعر قبل أن نبدأ.",
    stepsTitle: "كيف نفصّل حزامكِ",
    steps: [
      { t: "احجزي موعدًا على واتساب", d: "راسلينا على واتساب، ونتفق على موعد يناسبكِ في القاهرة أو الجيزة." },
      { t: "نقابلكِ ونأخذ مقاسكِ", d: "تقابلكِ واحدة من فريق فيكونا وتأخذ مقاس خصركِ بدقة." },
      { t: "تختارين الجلد بنفسكِ", d: "تعرض عليكِ الجلود الطبيعية لتريها وتلمسيها قبل أن تختاري." },
      { t: "نتفق على التصميم والسعر", d: "نتفق معًا على التصميم وكل التفاصيل والسعر قبل أن نبدأ، ثم نفصّل الحزام على مقاسكِ." },
    ],
    compareTitle: "الجلد الطبيعي أم جلد أحزمتنا الجاهزة؟",
    compare: "الجلد الطبيعي من جلد الحيوان: أثقل وأغلى، ويلين ويكتسب شكلًا خاصًا مع الاستعمال، ويحتاج تغذية بكريم للجلد من وقت لآخر. جلد أحزمتنا الجاهزة جلد صناعي: أخف وزنًا وأقل سعرًا، ولونه ثابت ومتوفر بألوان ونقشات أكثر. أحزمة الخصر الجاهزة في المتجر كلها من الجلد الصناعي ده، والجلد الطبيعي نفصّله حسب الطلب فقط.",
    elsewhereTitle: "خارج القاهرة والجيزة؟",
    elsewhere: "التفصيل من الجلد الطبيعي متاح في القاهرة والجيزة فقط. في باقي المحافظات اختاري من أحزمة الخصر الجاهزة من جلد، بتوصيل لكل محافظات مصر. وللمقاسات الأخرى في أحزمتنا الجاهزة راسلينا على واتساب.",
    cta: "احجزي موعدًا على واتساب",
    shop: "تصفحي أحزمة الخصر الجاهزة",
    whatsapp: "أهلاً فيكونا، أرغب في حجز موعد لتفصيل حزام وسط من الجلد الطبيعي على مقاسي.",
  },
  en: {
    name: "Natural leather, made to measure",
    h1: "Natural leather waist belts, made to your measurements",
    title: "Natural leather waist belt, made to measure | Vicuna",
    description: "A women's natural leather waist belt made to your size in Cairo and Giza: we take your measurements, show you the leathers and agree the design and price first.",
    lead: "In Cairo and Giza we make natural leather waist belts to your size: a member of the Vicuna team meets you, takes your measurements and shows you the leathers, and we agree on the design and price together before we start.",
    stepsTitle: "How we make your belt",
    steps: [
      { t: "Book on WhatsApp", d: "Message us on WhatsApp and we agree on a time that suits you, in Cairo or Giza." },
      { t: "We meet you and measure", d: "A member of the Vicuna team meets you and takes your waist measurement precisely." },
      { t: "You choose the leather", d: "She shows you the natural leathers, so you can see and touch them before you choose." },
      { t: "We agree the design and price", d: "We agree on the design, every detail and the price before we start, then make the belt to your size." },
    ],
    compareTitle: "Natural leather or vegan leather?",
    compare: "Natural leather is animal hide: heavier and more expensive, it softens and takes its own shape with use, and needs a leather conditioner from time to time. Vegan leather is a synthetic material: lighter and less expensive, with a steady colour in more colours and patterns. Every ready-made belt in the shop is vegan leather; natural leather is made to measure on request only.",
    elsewhereTitle: "Outside Cairo and Giza?",
    elsewhere: "Natural leather belts are made to measure in Cairo and Giza only. Everywhere else in Egypt, choose from our ready-made vegan leather waist belts, delivered to every governorate. For other sizes of our ready-made belts, message us on WhatsApp.",
    cta: "Book on WhatsApp",
    shop: "See the ready-made waist belts",
    whatsapp: "Hello Vicuna, I would like to book a made-to-measure natural leather waist belt.",
  },
};
