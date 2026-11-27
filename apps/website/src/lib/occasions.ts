// "Shop by occasion" pages (owner, 2026-11-11; ADR 0018; the abaya page, an outfit, 2026-11-26): a short list of belts picked for one kind of occasion, on its
// own page under the belts collection, in both languages. People search by the occasion ("حزام فستان سواريه"), so each
// page answers that search with belts to buy rather than an article. The belts are named by id; the page shows them in
// catalogue order. Occasion ids share the namespace of designs and products under BELTS_PATH and are permanent.
import { products, styles } from "../store.ts";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";

export interface OccasionText {
  /** Short name for tabs and breadcrumbs. */
  name: string;
  h1: string;
  /** Page title, at most 60 characters. */
  title: string;
  /** Meta description, 100 to 160 characters. */
  description: string;
  /** One line under the heading. */
  lead: string;
  /** A short paragraph under the belts. */
  about: string;
  tips: readonly string[];
}

export interface Occasion {
  id: string;
  /** Catalogue ids of the belts on the page. */
  products: readonly string[];
  text: Record<Lang, OccasionText>;
}

const d = site.deliveryDays;
const r = site.returnDays;

export const occasions: readonly Occasion[] = [
  {
    id: "soiree-belts",
    products: ["pattern-black", "lace-white", "wide-tie-white", "wide-tie-mustard", "wide-tie-burgundy", "wide-tie-black", "thin-tie-croc-wine", "ruffle-red"],
    text: {
      ar: {
        name: "سواريه وسهرة",
        h1: "أحزمة وسط للسواريه والسهرة",
        title: "حزام فستان سواريه وسهرة | أحزمة وسط | فيكونا",
        description: `حزام فستان سواريه وسهرة من جلد PU مستورد: عريض برباط، دانتيل، كروكو وبنقشة مميزة، يحدد الخصر ويغيّر شكل الفستان. توصيل لكل مصر خلال ${d} أيام واسترجاع ${r} يومًا.`,
        lead: "أحزمة وسط اخترناها لفستان السواريه والسهرة: تحدد الخصر وتمنح الفستان السادة التفصيلة التي تكفيه.",
        about: "حزام الوسط أبسط إكسسوارات فساتين السواريه وأكثرها تأثيرًا: يرسم الخصر، ويوازن الفستان المنفوش أو الواسع من الأسفل، ويجعل فستانًا ارتديتِه من قبل يبدو جديدًا.",
        tips: [
          "فستان سادة؟ اختاري حزام وسط فيه تفصيلة: دانتيل، كروكو، كشكشة أو نقشة مميزة.",
          "فستان مشغول بالترتر أو التطريز؟ يكفيه حزام وسط عريض سادة.",
          "الألوان الغامقة للسهرات المسائية، والأبيض والدانتيل للفساتين الفاتحة.",
        ],
      },
      en: {
        name: "Soirée and evening",
        h1: "Waist belts for soirée and evening dresses",
        title: "Belts for soirée and evening dresses | Vicuna",
        description: `Waist belts for soirée and evening dresses in PU leather: wide tie, lace, croc and signature pattern. Delivery across Egypt in ${d} working days, ${r}-day returns.`,
        lead: "Waist belts we picked for soirée and evening dresses: they define the waist and give a plain dress the one detail it needs.",
        about: "A waist belt is the simplest evening dress accessory, and the one that changes it most: it draws the waist, balances a full skirt, and makes a dress you have worn before look new.",
        tips: [
          "A plain dress? Choose a belt with a detail: lace, croc, ruffle or the signature pattern.",
          "A dress with sequins or embroidery? A plain wide belt is enough.",
          "Dark colours for evening, white and lace for light dresses.",
        ],
      },
    },
  },
  {
    id: "engagement-belts",
    products: ["pattern-brown", "lace-white", "wide-tie-white", "wide-tie-burgundy", "thin-tie-rose", "thin-tie-camel", "thin-tie-royal-blue", "thin-tie-croc-pink"],
    text: {
      ar: {
        name: "خطوبة وكتب كتاب",
        h1: "أحزمة وسط لفستان الخطوبة وكتب الكتاب",
        title: "حزام فستان خطوبة وكتب كتاب | أحزمة وسط | فيكونا",
        description: `حزام وسط لفستان الخطوبة وكتب الكتاب من جلد PU مستورد: دانتيل ورباط عريض وكروكو بألوان هادئة، يكمّل الفستان البسيط ويحدد الخصر. توصيل لكل مصر خلال ${d} أيام.`,
        lead: "أحزمة وسط تكمّل فستان الخطوبة أو كتب الكتاب البسيط: ألوان هادئة وتفاصيل رقيقة تظهر جميلة في الصور.",
        about: "الفستان البسيط يحتاج تفصيلة واحدة تجعله فستان مناسبة، وحزام الوسط أسهل إكسسوارات الخطوبة: يحدد الخصر، ويبقى مريحًا طوال اليوم لأن رباطه يُضبط على مقاسكِ.",
        tips: [
          "فستان أبيض أو أوف وايت: أبيض على أبيض لإطلالة هادئة، أو لون غامق لتباين واضح.",
          "فستان ساتان سادة: الدانتيل يضيف رقة دون أن يثقل الفستان.",
          "للمحجبات: اربطي حزام الوسط العريض على أضيق نقطة في الخصر فوق الفستان الواسع أو الكاب.",
        ],
      },
      en: {
        name: "Engagement and katb el-ketab",
        h1: "Waist belts for engagement and katb el-ketab dresses",
        title: "Belts for engagement dresses | Vicuna",
        description: `Waist belts for engagement and katb el-ketab dresses in PU leather: lace, wide tie and croc in soft colours. Delivery in ${d} working days, ${r}-day returns.`,
        lead: "Waist belts that finish a simple engagement or katb el-ketab dress: soft colours and fine details that look good in photos.",
        about: "A simple dress needs one detail to become an occasion dress, and a waist belt is the easiest engagement accessory: it defines the waist and stays comfortable all day, because the tie adjusts to your size.",
        tips: [
          "A white or off-white dress: white on white for a quiet look, or a dark colour for clear contrast.",
          "A plain satin dress: lace adds softness without weighing the dress down.",
          "With a hijab: tie a wide belt at the narrowest point of the waist, over a loose dress or a cape.",
        ],
      },
    },
  },
  {
    id: "birthday-belts",
    products: ["wide-tie-mustard", "wide-tie-green", "thin-tie-red", "thin-tie-orange", "thin-tie-sky-blue", "thin-tie-royal-blue", "thin-tie-croc-pink", "ruffle-red"],
    text: {
      ar: {
        name: "أعياد ميلاد وخروجات",
        h1: "أحزمة وسط لأعياد الميلاد والخروجات",
        title: "أحزمة وسط للبس عيد الميلاد والخروجات | فيكونا",
        description: `أحزمة وسط بألوان مبهجة للبس عيد الميلاد والخروجات، من جلد PU مستورد: تحوّل الفستان السادة أو القميص والبنطلون إلى إطلالة حفلة. توصيل لكل مصر خلال ${d} أيام.`,
        lead: "ألوان مبهجة تحوّل فستانًا سادة أو قميصًا وبنطلونًا إلى إطلالة عيد ميلاد.",
        about: "عيد الميلاد لا يحتاج إلى فستان جديد: قطعة من خزانتكِ وحزام وسط بلون قوي يكفيان. وهو هدية لطيفة أيضًا، لأن الرباط يُضبط على المقاس.",
        tips: [
          "فستان أسود سادة: حزام وسط بلون قوي أو بكشكشة يكفي ليصبح إطلالة حفلة.",
          "قميص وبنطلون واسع: حزام وسط عريض بفيونكة كبيرة من الأمام.",
          "ملابس منقوشة أو ملوّنة: حزام وسط سادة بلون من ألوان النقشة.",
        ],
      },
      en: {
        name: "Birthdays and outings",
        h1: "Waist belts for birthdays and outings",
        title: "Belts for birthday and party outfits | Vicuna",
        description: `Bright waist belts for birthday and party outfits in PU leather: they turn a plain dress, or a shirt and trousers, into a party look. Delivery in ${d} days.`,
        lead: "Bright colours that turn a plain dress, or a shirt and trousers, into a birthday look.",
        about: "A birthday does not need a new dress: a piece from your wardrobe and a waist belt in a strong colour are enough. It is a kind gift too, because the tie adjusts to the size.",
        tips: [
          "A plain black dress: a belt in a strong colour, or with ruffles, makes it a party look.",
          "A shirt and wide trousers: a wide belt with a big bow at the front.",
          "Printed or colourful clothes: a plain belt in one of the print's colours.",
        ],
      },
    },
  },
  {
    id: "formal-belts",
    products: ["pattern-brown", "pattern-black", "wide-tie-burgundy", "wide-tie-black", "thin-tie-camel", "thin-tie-green", "thin-tie-croc-wine", "ruffle-brown"],
    text: {
      ar: {
        name: "مناسبات رسمية",
        h1: "أحزمة وسط للمناسبات الرسمية والعمل",
        title: "أحزمة وسط للمناسبات الرسمية والعمل | فيكونا",
        description: `أحزمة وسط بألوان هادئة للمناسبات الرسمية والعمل والعزومات، من جلد PU مستورد: تجعل القميص والبنطلون أو الفستان السادة إطلالة مرتبة. توصيل لكل مصر خلال ${d} أيام.`,
        lead: "ألوان هادئة وخطوط بسيطة لإطلالة رسمية مرتبة، بفستان سادة أو قميص وبنطلون.",
        about: "في المناسبات الرسمية يكفي أن تكون الإطلالة مرتبة: قطع سادة وحزام وسط واحد يحدد الخصر. اختاري عقدة مخفية أو فيونكة صغيرة للشكل الأهدأ.",
        tips: [
          "قميص وبنطلون واسع فاتح: حزام وسط أسود أو بني فوق القميص.",
          "فستان ميدي أو طويل سادة: حزام وسط غامق يرسم الخصر بوضوح.",
          "للمحجبات: حزام الوسط فوق القميص الطويل أو الكيمونو يجمع الطبقات.",
        ],
      },
      en: {
        name: "Formal and work",
        h1: "Waist belts for formal occasions and work",
        title: "Belts for formal occasions and work | Vicuna",
        description: `Waist belts in quiet colours for formal occasions and work, in PU leather: they make a shirt and trousers or a plain dress look neat. Delivery in ${d} days.`,
        lead: "Quiet colours and simple lines for a neat formal look, with a plain dress or a shirt and trousers.",
        about: "A formal occasion only asks for a neat look: plain pieces and one waist belt that defines the waist. Choose a hidden knot or a small bow for the quietest shape.",
        tips: [
          "A shirt and light wide trousers: a black or brown belt over the shirt.",
          "A plain midi or long dress: a dark belt draws the waist clearly.",
          "With a hijab: a belt over a long shirt or a kimono gathers the layers.",
        ],
      },
    },
  },
  {
    // An outfit rather than an occasion (2026-11-26): Google Egypt suggests "حزام عباية", "حزام عباية اسود",
    // "belt for abaya". The belts and advice follow the abaya guides (belt-with-abaya, how-to-wear-a-belt-with-an-abaya).
    id: "abaya-belts",
    products: ["pattern-brown", "pattern-black", "lace-white", "wide-tie-white", "wide-tie-burgundy", "wide-tie-black", "thin-tie-camel", "thin-tie-croc-wine"],
    text: {
      ar: {
        name: "مع العباية",
        h1: "أحزمة وسط للعباية",
        title: "حزام عباية: أحزمة وسط للعباية والكيمونو | فيكونا",
        description: `حزام عباية من جلد PU مستورد: أحزمة وسط عريضة وبرباط رفيع ودانتيل، تحدد الخصر على العباية المفتوحة أو المقفولة والكيمونو. توصيل لكل مصر خلال ${d} أيام.`,
        lead: "أحزمة وسط اخترناها للعباية: تحدد الخصر وتجمع العباية الواسعة عند الوسط دون أن تضيّقها.",
        about: "قصة العباية الواسعة المستقيمة سر راحتها، لكنها تخفي الخصر. حزام الوسط يحدد الخصر فيبدو الطول أكثر والشكل متناسقًا، ويبقى القماش منسدلًا تحته. اربطيه مريحًا لا مشدودًا.",
        tips: [
          "عباية مفتوحة فوق فستان: اربطي الحزام على الفستان من الداخل، فتنزل العباية من الجانبين ويظهر الحزام في المنتصف.",
          "عباية مقفولة: اربطي حزامًا عريضًا فوقها مباشرة عند أضيق نقطة في الخصر، فالحزام الرفيع يضيع في القماش.",
          "عباية مطرزة: الدانتيل يكمّل التطريز ولا ينافسه، وعلى العباية السادة يمنحها حزام الكروكو أو النقشة شخصية.",
        ],
      },
      en: {
        name: "With an abaya",
        h1: "Waist belts for abayas",
        title: "Abaya belts: waist belts for abayas and kimonos | Vicuna",
        description: `Waist belts for abayas in PU leather: wide, thin tie and lace belts that define the waist over an open or closed abaya or a kimono. Delivery in ${d} days.`,
        lead: "Waist belts we picked for abayas: they define the waist and gather a loose abaya at the middle without making it tight.",
        about: "A wide, straight cut is what makes an abaya comfortable, but it hides the waist. A waist belt defines it, so you look taller and better proportioned, while the fabric still falls freely below. Tie it comfortably, not tight.",
        tips: [
          "An open abaya over a dress: tie the belt on the dress underneath, so the abaya falls at the sides and the belt shows in the middle.",
          "A closed abaya: tie a wide belt right over it at the narrowest point of the waist; a thin one gets lost in the fabric.",
          "An embroidered abaya: lace finishes the embroidery instead of competing with it; on a plain abaya, a croc or patterned belt gives it character.",
        ],
      },
    },
  },
];

const byId = new Map(occasions.map((o) => [o.id, o]));

// One namespace under the belts collection (ADR 0009): an occasion id must not be a design or a belt.
for (const o of occasions) {
  if (styles.some((s) => s.id === o.id) || products.some((p) => p.id === o.id)) throw new Error(`Occasion id "${o.id}" collides with a design or a product`);
}

export const getOccasion = (id: string): Occasion | undefined => byId.get(id);

/** The occasion's belts, in catalogue order (the signature pattern first, then lace: AGENTS.md). */
export function productsOfOccasion(id: string) {
  const o = byId.get(id);
  if (!o) throw new Error(`Unknown occasion ${id}`);
  return products.filter((p) => o.products.includes(p.id));
}
