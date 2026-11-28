// The facts every belt page states (material, size, craft, delivery), written once for the product page's "More info"
// and the design pages' notes, and each design's short styling note (owner, 2026-11-11: fuller design pages for search).
// Colours, prices, sizes and day counts are read from the catalogue, lib/designs.ts and site.ts, never typed here.
import { beltsUrl, hasHigherPrices, price, productsOfStyle, shadeName, styleText } from "../store.ts";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";
import { colourCount, designOf } from "./designs.ts";
import { occasions } from "./occasions.ts";
import type { CatalogProduct } from "@platform/commerce";

/** Label and text of each "More info" row for a design, in page order. */
export function infoRows(lang: Lang, styleId: string): [string, string][] {
  const specs = designOf(styleId).specs[lang];
  return lang === "ar"
    ? [
        ["الخامة", "جلد PU مستورد، نختاره بأنفسنا من خامات عالية الجودة بمعايير عالمية. مضمون 100%."],
        ["المقاس", specs.length ? `${specs.join("، ")}. نفصّل مقاسًا خاصًا عند الطلب.` : `المقاس المعتاد بعرض 14 سم وطول 140 سم، ويناسب حتى ${site.maxWeightKg} كجم. نفصّل مقاسًا خاصًا عند الطلب.`],
        ["الصنعة", "قصّ بالليزر وخياطة يدوية."],
        ["التوصيل والاسترجاع", `توصيل خلال ${site.deliveryDays} أيام عمل إلى جميع المحافظات، واسترجاع خلال ${site.returnDays} يومًا. الدفع عند الاستلام أو بالكارت.`],
      ]
    : [
        ["Material", "Imported PU leather, chosen by us from high-quality materials made to international standards. 100% guaranteed."],
        ["Size", specs.length ? `${specs.join(", ")}. We make a custom size on request.` : `The usual size is 14 cm wide and 140 cm long and fits up to ${site.maxWeightKg} kg. We make a custom size on request.`],
        ["Craft", "Laser-cut and sewn by hand."],
        ["Delivery and returns", `Delivery in ${site.deliveryDays} working days to every governorate, ${site.returnDays}-day returns. Cash on delivery or card.`],
      ];
}

/** How to wear each design: styling advice only, no facts that can go out of date. */
const wear: Readonly<Record<string, Record<Lang, string>>> = {
  pattern: {
    ar: "النقشة البارزة هي بطلة الإطلالة، لذلك يليق هذا الحزام بالقطع السادة: فستان طويل هادئ، قميص مع بنطلون واسع، أو كيمونو مفتوح فوق فستان. ضعيه على أضيق نقطة في الخصر ودعيه القطعة اللافتة الوحيدة.",
    en: "The raised pattern is the statement, so this belt suits plain pieces: a quiet long dress, a shirt with wide trousers, or an open kimono over a dress. Wear it at the narrowest point of the waist and let it be the one piece that stands out.",
  },
  lace: {
    ar: "أرقّ تصميماتنا: يليق بفساتين الساتان والشيفون والألوان الفاتحة، ويضيف لمسة رومانسية إلى فستان الخطوبة أو كتب الكتاب أو السهرة الهادئة. الفستان السادة يكمّله الدانتيل، أما الفستان المشغول بالتطريز فيناسبه حزام وسط سادة.",
    en: "Our softest design: it suits satin and chiffon dresses and light colours, and adds a romantic touch to an engagement, katb el-ketab or quiet evening dress. Lace finishes a plain dress; a dress that is already embroidered is better with a plain belt.",
  },
  "wide-tie": {
    ar: "حزام لف يلتف حول الخصر ويُربط من الأمام، وفيونكته الكبيرة هي ما يلفت النظر، لذلك يليق بالفستان السادة الطويل، وبالقميص مع البنطلون الواسع، وبالعباية والكيمونو. اختاري لونًا هادئًا لإطلالة كلاسيكية، أو لونًا قويًا عندما تريدين لحزام الوسط أن يكون لون الإطلالة.",
    en: "A wrap belt that goes around the waist and ties at the front; its big bow is what catches the eye, so it suits a plain long dress, a shirt with wide trousers, an abaya or a kimono. Choose a quiet colour for a classic look, or a strong one when you want the belt to be the colour of the outfit.",
  },
  "thin-tie": {
    ar: "الحزام عريض ورباطه رفيع، فيحدد الخصر بهدوء دون فيونكة كبيرة. يليق بالفستان المجسّم وفستان القميص والأقمشة الخفيفة، وبالبلوزة مع الجيبة. السادة للإطلالات اليومية، والكروكو بملمسه البارز للسهرة والمناسبات.",
    en: "The belt is wide and the tie is thin, so it defines the waist quietly, without a big bow. It suits a fitted dress, a shirt dress and light fabrics, or a blouse with a skirt. Plain for every day; croc, with its raised texture, for evenings and occasions.",
  },
  ruffle: {
    ar: "الكشكشة تضيف حركة وأنوثة، فتليق بالفستان السادة الضيق أو المستقيم وبالقميص الطويل. دعيه القطعة الوحيدة ذات التفاصيل في الإطلالة حتى تأخذ الكشكشة حقها.",
    en: "Ruffles add movement and softness, so it suits a plain fitted or straight dress, or a long shirt. Let it be the only detailed piece of the outfit, so the ruffles get their due.",
  },
};

export interface DesignNotes {
  /** Heading of the notes under the belts. */
  heading: string;
  wear: string;
  /** Colours and price, then the same rows as the product page. */
  rows: [string, string][];
}

/** The notes under the belts on a design page. */
export function designNotes(lang: Lang, styleId: string): DesignNotes {
  const text = wear[styleId]?.[lang];
  if (!text) throw new Error(`Missing styling note for design ${styleId}`);
  const list = productsOfStyle(styleId);
  const name = styleText(lang, styleId).name;
  const from = hasHigherPrices(styleId);
  const shades = list.map((p) => shadeName(lang, p));
  const colours: [string, string] =
    lang === "ar"
      ? ["الألوان والسعر", `${colourCount(lang, list.length)}: ${shades.join("، ")}. السعر ${from ? "يبدأ من " : ""}${price(styleId)} جنيه.`]
      : ["Colours and price", `${colourCount(lang, list.length)}: ${shades.join(", ")}. ${from ? "From" : "Price"} ${price(styleId)} EGP.`];
  return {
    heading: lang === "ar" ? `حزام وسط ${name}: كيف ترتدينه` : `How to wear the ${name} waist belt`,
    wear: text,
    rows: [colours, ...infoRows(lang, styleId)],
  };
}

/** How to look after each design (the same advice as the size and material guide's care section). */
const care: Readonly<Record<string, Record<Lang, string>>> = (() => {
  const base = {
    ar: "امسحيه بقطعة قماش ناعمة مبللة قليلًا ثم جفّفيه، وابتعدي عن المنظفات القوية والكحول. لا تغسليه في الغسالة ولا تكويه. احفظيه ملفوفًا لفة واسعة أو معلّقًا مفرودًا في كيس قماش، بعيدًا عن الرطوبة والشمس، ولا تضعي فوقه أشياء ثقيلة.",
    en: "Wipe it with a soft, slightly damp cloth, then dry it, and keep it away from strong cleaners and alcohol. Do not machine-wash or iron it. Store it loosely rolled or hanging flat in a fabric bag, away from damp and sun, with nothing heavy on top.",
  };
  const plus = (ar: string, en: string) => ({ ar: `${base.ar} ${ar}`, en: `${base.en} ${en}` });
  return {
    pattern: plus("امسحي النقشة البارزة في اتجاهها حتى لا يستقر فيها الغبار.", "Wipe the raised pattern along its lines so dust does not settle in it."),
    lace: plus("للدانتيل: إذا ظهرت بقعة صغيرة فامسحيها برفق بقماشة مبللة دون فرك حتى لا تنشد الخيوط.", "For the lace: dab a small mark gently with a damp cloth, without rubbing, so the threads do not pull."),
    "wide-tie": base,
    "thin-tie": plus("الكروكو: امسحيه في اتجاه النقشة حتى لا يستقر الغبار في تجاويفها.", "Croc: wipe along the pattern so dust does not settle in the grooves."),
    ruffle: plus("احفظيه دون شدّ حتى يحتفظ الأستك بمرونته.", "Store it unstretched so the elastic keeps its spring."),
  };
})();

/** One "More info" row on a product page; `links` are shown under the text. */
export interface ProductRow {
  title: string;
  text: string;
  links?: readonly { label: string; href: string }[];
}

/**
 * A product page's "More info", in the order a shopper reads a listing (owner, 2026-11-16): features, material, size,
 * how to wear it, the occasions it is picked for, its colours, then craft and delivery. Every fact comes from the
 * catalogue, lib/designs.ts, lib/occasions.ts and site.ts; nothing is typed for one belt.
 */
export function productRows(lang: Lang, product: CatalogProduct): ProductRow[] {
  const ar = lang === "ar";
  const st = styleText(lang, product.style);
  const [material, size, craft, delivery] = infoRows(lang, product.style).map(([title, text]) => ({ title, text }));
  // By design, not by colour: the page changes colour in place, and these rows stay the same.
  const siblings = productsOfStyle(product.style);
  const picked = occasions.filter((o) => siblings.some((p) => o.products.includes(p.id)));
  const shades = siblings.map((p) => shadeName(lang, p));
  const rows: (ProductRow | undefined)[] = [
    { title: ar ? "المميزات" : "Features", text: st.intro },
    material,
    size,
    { title: ar ? "كيف ترتدينه" : "How to wear it", text: wear[product.style]?.[lang] ?? "" },
    picked.length
      ? {
          title: ar ? "المناسبات" : "Occasions",
          text: ar ? "اخترنا هذا التصميم من أحزمة الوسط المناسبة لـ:" : "We picked this design for:",
          links: picked.map((o) => ({ label: o.text[lang].name, href: beltsUrl(lang, o.id) })),
        }
      : undefined,
    { title: ar ? "الألوان" : "Colours", text: `${colourCount(lang, shades.length)}: ${shades.join(ar ? "، " : ", ")}.` },
    { title: ar ? "العناية بالحزام" : "Care", text: care[product.style]?.[lang] ?? "" },
    craft,
    delivery,
    {
      title: ar ? "الضمان" : "Warranty",
      text: ar
        ? `ضمان ${site.warrantyMonths === 12 ? "سنة" : `${site.warrantyMonths} شهرًا`} ضد عيوب الصناعة من يوم الاستلام: نصلح الحزام أو نستبدله مجانًا.`
        : `A ${site.warrantyMonths === 12 ? "one-year" : `${site.warrantyMonths}-month`} warranty against manufacturing defects from delivery: we repair or replace the belt free of charge.`,
    },
  ];
  return rows.filter((r): r is ProductRow => !!r && !!r.text);
}

/** The designs that have a styling note (tests: exactly the designs of the catalogue). */
export const designsWithNotes: readonly string[] = Object.keys(wear);
