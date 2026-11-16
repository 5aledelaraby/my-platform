// The facts every belt page states (material, size, craft, delivery), written once for the product page's "More info"
// and the design pages' notes, and each design's short styling note (owner, 2026-11-11: fuller design pages for search).
// Colours, prices, sizes and day counts are read from the catalogue, lib/designs.ts and site.ts, never typed here.
import { hasHigherPrices, price, productsOfStyle, shadeName, styleText } from "../store.ts";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";
import { colourCount, designOf } from "./designs.ts";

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
    ar: "الفيونكة الكبيرة هي ما يلفت النظر، لذلك يليق بالفستان السادة الطويل، وبالقميص مع البنطلون الواسع، وبالعباية والكيمونو. اختاري لونًا هادئًا لإطلالة كلاسيكية، أو لونًا قويًا عندما تريدين لحزام الوسط أن يكون لون الإطلالة.",
    en: "The big bow is what catches the eye, so it suits a plain long dress, a shirt with wide trousers, an abaya or a kimono. Choose a quiet colour for a classic look, or a strong one when you want the belt to be the colour of the outfit.",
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

/** The designs that have a styling note (tests: exactly the designs of the catalogue). */
export const designsWithNotes: readonly string[] = Object.keys(wear);
