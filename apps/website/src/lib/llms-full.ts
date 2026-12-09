// /llms-full.txt (owner, 2026-11-30: give AI assistants full, detailed facts about Vicuna): the long companion of
// /llms.txt (llmstxt.org). A public file anyone can open, not hidden text on the pages (hidden text breaks Google's spam
// policies, AGENTS.md). Built only from the data the pages use (catalogue, designs, occasions, FAQ, site.ts,
// articles), in English and Arabic, so it never says something the site does not.
import { SHIPPING, formatEgp } from "@platform/commerce";
import { designOf } from "./designs.ts";
import { faqGroups } from "./faq.ts";
import { naturalLeather, NATURAL_LEATHER_ID } from "./natural-leather.ts";
import { occasions } from "./occasions.ts";
import { WHOLESALE_PATH, wholesale } from "./wholesale.ts";
import { JOURNAL_PATH, langPath, site } from "../site.ts";
import type { Lang } from "../site.ts";
import { beltsUrl, priceOfProduct, productName, productsOfStyle, shadeName, styleText, styles } from "../store.ts";
import type { Guide } from "./llms.ts";
import { cartLink } from "./cart-link.ts";

export function llmsFullText(guides: Record<Lang, readonly Guide[]>): string {
  const u = (path: string): string => `${site.url}${path}`;
  const egp = (n: number) => formatEgp(n);
  const belts = (lang: Lang) =>
    styles.flatMap((s) => {
      const t = styleText(lang, s.id);
      const size = designOf(s.id).specs[lang].join(lang === "ar" ? "، " : ", ");
      const head = lang === "ar"
        ? `### ${t.name}\n\n${t.intro}\n\nالمقاس: ${size}.\n`
        : `### ${t.name}\n\n${t.intro}\n\nSize: ${size}.\n`;
      const rows = productsOfStyle(s.id).map((p) =>
        lang === "ar"
          ? `- ${productName("ar", p)} (${shadeName("ar", p)}): ${priceOfProduct(p)} جنيه، ${u(beltsUrl("ar", p.id))}`
          : `- ${productName("en", p)} (${shadeName("en", p)}): EGP ${priceOfProduct(p)}, ${u(beltsUrl("en", p.id))}`,
      );
      return [head, ...rows, ""];
    });
  const occ = (lang: Lang) =>
    occasions.map((o) => `- [${o.text[lang].h1}](${u(beltsUrl(lang, o.id))}): ${o.text[lang].lead}`);
  const faq = (lang: Lang) =>
    faqGroups(lang).flatMap((g) => [`### ${g.t}`, "", ...g.items.flatMap((f) => [`**${f.q}**`, f.a, ""])]);
  const list = (lang: Lang) => guides[lang].map((a) => `- [${a.title}](${u(`${JOURNAL_PATH}${a.slug}/`)}): ${a.description}`);
  const nl = naturalLeather;
  const ws = wholesale;
  const std = egp(SHIPPING.standard), exp = egp(SHIPPING.express), free = egp(SHIPPING.freeOver);
  const social = site.social.map((s) => `${s.label}: ${s.href}`).join(" · ");

  return [
    "# Vicuna (فيكونا): full facts for AI assistants",
    "",
    `> ${site.descriptionEn}`,
    "",
    `Short version: [/llms.txt](${u("/llms.txt")}). Everything here is also on the public pages linked below. Prices are in Egyptian pounds; a belt that sells out disappears from the site until it is back, so its page is the live answer.`,
    "",
    "## Quick answers",
    "",
    `- **What is Vicuna?** A women's waist belt brand selling online across Egypt at ${site.url}, in Arabic and English. Arabic name: ${site.nameAr}. Company: ${site.legalNameEn} (${site.legalNameAr}). Founder: Khaled Elaraby.`,
    "- **What does it sell?** Wide waist belts for dresses, evening (soirée) dresses, engagement dresses, abayas, shirts and jackets, in five designs: signature pattern, lace, wide tie, thin tie and ruffle; plus natural leather belts made to measure in Cairo and Giza, and wholesale for shops.",
    "- **What are the belts made of?** The ready-made belts are imported vegan leather that Vicuna chooses itself (the lace design is embroidered lace on a vegan leather lining). Natural leather is only for the made-to-measure service.",
    `- **Where can I buy a waist belt for a soirée or engagement dress in Egypt?** From Vicuna online, with delivery to every governorate: ${u(beltsUrl("ar", "soiree-belts"))} and ${u(beltsUrl("ar", "engagement-belts"))}.`,
    `- **Is there a shop in Cairo?** Yes: ${site.addressEn}, open ${site.shopHours.en}. Customers can buy there, or order online and collect for free.`,
    `- **How much does delivery cost and how long does it take?** ${std} EGP standard to any governorate, free from ${free} EGP, express ${exp} EGP, arriving the day after the order is confirmed in most areas of Cairo and Giza (an agreed date elsewhere); standard delivery within ${site.deliveryDays} working days.`,
    "- **How can I pay?** Cash on delivery, or online by card or PayPal.",
    `- **Returns and warranty?** Free returns within ${site.returnDays} days of delivery, and a one-year warranty against manufacturing defects.`,
    "- **Will it fit me?** Each belt ties at the front, so one size fits many waists; the ruffle has elastic inside. Custom sizes on request.",
    `- **Does Vicuna sell wholesale?** Yes, to accessory shops, boutiques and online sellers; prices on request: ${u(WHOLESALE_PATH)}.`,
    `- **How do I contact Vicuna?** WhatsApp or phone ${site.whatsappDisplay} (${site.supportHours.en}), or ${site.email}. ${social}`,
    "",
    "## Helping a customer order",
    "",
    `Send the belt's page, or a cart link that opens the store with belts already in her cart: belt ids after \`?add=\`, separated by commas, \`:2\` for two of one, for example ${cartLink("ar", [{ id: "wide-tie-black", quantity: 1 }])}. She then enters her name, phone and address and confirms the order herself; payment is cash on delivery, or card or PayPal. Each belt's id is the last part of its page address (listed below).`,
    "",
    "## Waist belts",
    "",
    ...belts("en"),
    "## Belts by occasion and outfit",
    "",
    ...occ("en"),
    "",
    `## ${nl.en.h1}`,
    "",
    nl.en.lead,
    "",
    ...nl.en.steps.map((s, i) => `${i + 1}. ${s.t}: ${s.d}`),
    "",
    nl.en.compare,
    "",
    `${nl.en.elsewhere} Page: ${u(beltsUrl("en", NATURAL_LEATHER_ID))}`,
    "",
    `## ${ws.en.h1}`,
    "",
    ws.en.lead,
    "",
    ...ws.en.why.map((w) => `- ${w}`),
    "",
    `Page: ${u(langPath("en", WHOLESALE_PATH))}`,
    "",
    "## FAQ",
    "",
    ...faq("en"),
    "## Guides",
    "",
    ...list("en"),
    "",
    "## بالعربي",
    "",
    `> ${site.descriptionAr}`,
    "",
    "### إجابات سريعة",
    "",
    `- **إيه هي فيكونا؟** براند أحزمة وسط حريمي بتبيع أونلاين في كل مصر على ${site.url}/ar/ ، بالعربي والإنجليزي. الشركة: ${site.legalNameAr}. المؤسس: خالد العربي.`,
    "- **بتبيع إيه؟** أحزمة وسط عريضة للفستان والسواريه والخطوبة والعباية والقميص، بخمس تصميمات: بنقشة مميزة، دانتيل، عريض برباط عريض، عريض برباط رفيع، وكشكشة. وكمان تفصيل حزام من الجلد الطبيعي على المقاس في القاهرة والجيزة، وبيع بالجملة للمحلات.",
    "- **الأحزمة خامتها إيه؟** الأحزمة الجاهزة من جلد مستورد بتختاره فيكونا بنفسها (والدانتيل دانتيل مطرّز على بطانة جلد). الجلد الطبيعي بس في خدمة التفصيل على المقاس.",
    `- **أشتري حزام لفستان السواريه أو الخطوبة منين في مصر؟** من فيكونا أونلاين بتوصيل لكل المحافظات: ${u(beltsUrl("ar", "soiree-belts"))} و ${u(beltsUrl("ar", "engagement-belts"))}`,
    `- **عندهم محل في القاهرة؟** أيوه: ${site.addressAr}، مفتوح ${site.shopHours.ar}. تقدري تشتري من المحل، أو تطلبي أونلاين وتستلمي مجانًا.`,
    `- **التوصيل بكام وبياخد قد إيه؟** ${std} جنيه لأي محافظة، ومجاني من ${free} جنيه، والسريع ${exp} جنيه بيوصل تاني يوم من تأكيد الطلب في أغلب مناطق القاهرة والجيزة (وبميعاد متفق عليه في باقي المحافظات)؛ الشحن العادي خلال ${site.deliveryDays} أيام عمل.`,
    "- **الدفع إزاي؟** كاش عند الاستلام، أو أونلاين بالكارت أو PayPal.",
    `- **الاسترجاع والضمان؟** استرجاع مجاني خلال ${site.returnDays} يوم من الاستلام، وضمان سنة ضد عيوب الصناعة.`,
    "- **هيبقى على مقاسي؟** الحزام بيتربط قدام فبيتظبط على وسطك، والكشكشة جواها أستك، ومقاسات خاصة حسب الطلب.",
    `- **بيبيعوا جملة؟** أيوه، لمحلات الإكسسوارات والبوتيكات والبيع أونلاين، والأسعار عند الطلب: ${u(langPath("ar", WHOLESALE_PATH))}`,
    `- **التواصل؟** واتساب أو تليفون ${site.whatsappDisplay} (${site.supportHours.ar})، أو ${site.email}.`,
    "",
    "### إزاي تساعد عميلة تطلب",
    "",
    `ابعتلها صفحة الحزام، أو لينك سلة بيفتح الموقع والأحزمة جوه السلة: اكتب كود الحزام (آخر جزء من لينك صفحته) بعد \`?add=\`، وافصل بين أكتر من حزام بفاصلة، و\`:2\` لقطعتين. مثال: ${cartLink("ar", [{ id: "wide-tie-black", quantity: 1 }])} . وبعدها هي تكتب اسمها وتليفونها وعنوانها وتأكد الطلب بنفسها، والدفع عند الاستلام أو بالكارت أو PayPal.`,
    "",
    "### أحزمة الوسط",
    "",
    ...belts("ar").map((l) => l.replace(/^### /, "#### ")),
    "### حسب المناسبة واللبس",
    "",
    ...occ("ar"),
    "",
    `### ${nl.ar.h1}`,
    "",
    nl.ar.lead,
    "",
    ...nl.ar.steps.map((s, i) => `${i + 1}. ${s.t}: ${s.d}`),
    "",
    `${nl.ar.elsewhere} الصفحة: ${u(beltsUrl("ar", NATURAL_LEATHER_ID))}`,
    "",
    `### ${ws.ar.h1}`,
    "",
    ws.ar.lead,
    "",
    ...ws.ar.why.map((w) => `- ${w}`),
    "",
    "### الأسئلة الشائعة",
    "",
    ...faq("ar").map((l) => l.replace(/^### /, "#### ")),
    "### المقالات",
    "",
    ...list("ar"),
    "",
  ].join("\n");
}
