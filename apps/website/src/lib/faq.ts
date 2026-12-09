// The FAQ (owner-approved answers), shared by the /faq/ page and /llms-full.txt so both always say the same thing.
// Numbers come from site.ts and @platform/commerce; the belts questions are the ones on the belts page (home-copy.ts).
import { SHIPPING, formatEgp } from "@platform/commerce";
import { homeCopy } from "../home-copy.ts";
import { site } from "../site.ts";
import type { Lang } from "../site.ts";

export interface FaqGroup { t: string; items: readonly { q: string; a: string }[] }

export function faqGroups(lang: Lang): FaqGroup[] {
  const ar = lang === "ar";
  const std = formatEgp(SHIPPING.standard);
  const exp = formatEgp(SHIPPING.express);
  const free = formatEgp(SHIPPING.freeOver);
  const groups: FaqGroup[] = ar
  ? [
      {
        t: "الطلب والتوصيل",
        items: [
          { q: "كم تكلفة الشحن؟", a: `الشحن العادي ${std} جنيه لأي محافظة، ومجاني للطلبات من ${free} جنيه. الشحن السريع ${exp} جنيه: يصلكِ في اليوم التالي لتأكيد الطلب في أغلب مناطق القاهرة والجيزة، وفي باقي المحافظات نتفق معكِ على موعده.` },
          homeCopy.ar.faq[0]!,
          homeCopy.ar.faq[1]!,
          { q: "هل يمكنني تعديل الطلب أو إلغاؤه؟", a: "نعم، دون أي مصاريف في أي وقت قبل شحنه. راسلينا على واتساب ومعكِ رقم الطلب." },
          { q: "كيف أستخدم كود الخصم؟", a: "اكتبي الكود في خانة «كود الخصم» في السلة قبل تأكيد الطلب، ويظهر الخصم في الإجمالي على الفور." },
        ],
      },
      {
        t: "الاسترجاع والاستبدال",
        items: [
          homeCopy.ar.faq[2]!,
          { q: "هل أدفع مصاريف شحن الإرجاع؟", a: "لا، نتحمل نحن مصاريف شحن الإرجاع والاستبدال." },
        ],
      },
      {
        t: "أحزمة الخصر والمقاسات",
        items: [
          homeCopy.ar.faq[3]!,
          homeCopy.ar.faq[4]!,
          { q: "هل على الأحزمة ضمان؟", a: "نعم، كل حزام عليه ضمان سنة ضد عيوب الصناعة من يوم الاستلام: نصلحه أو نستبدله مجانًا. راسلينا على واتساب بصورة للعيب." },
          { q: "كيف أحافظ على حزام الوسط؟", a: "امسحيه بقطعة قماش ناعمة مبللة قليلًا ثم جفّفيه، ولا تغسليه في الغسالة ولا تكويه. احفظيه ملفوفًا لفة واسعة في كيس قماش بعيدًا عن الرطوبة والشمس." },
          { q: "هل تفصّلون أحزمة من الجلد الطبيعي؟", a: "نعم، في القاهرة والجيزة: تقابلكِ واحدة من فريقنا لتأخذ المقاس وتعرض عليكِ الجلود، ونتفق على التصميم والسعر قبل البدء." },
          { q: "ما الفرق بين الجلد الطبيعي وجلد أحزمتنا الجاهزة؟", a: "الجلد الطبيعي من جلد الحيوان: أثقل وأغلى، ويلين ويكتسب شكلًا خاصًا مع الاستعمال، ويحتاج تغذية بكريم للجلد من وقت لآخر. جلد أحزمتنا الجاهزة جلد صناعي: أخف وزنًا وأقل سعرًا، ولونه ثابت ومتوفر بألوان ونقشات أكثر، وسطحه يُمسح بسهولة بقماشة مبللة. أحزمة المتجر كلها من الجلد الصناعي ده، والجلد الطبيعي نفصّله حسب الطلب." },
          { q: "هل أحزمة فيكونا كورسيه؟", a: "لا، أحزمتنا أحزمة وسط عريضة بلا عِظام ولا أسلاك، تُربط من الأمام فتُضبط على مقاس الخصر. لكنها تعطي نفس شكل الخصر المحدد الذي يعطيه حزام الكورسيه، وبراحة طوال اليوم. الأعرض بينها حزام النقشة المميزة وحزام الرباط العريض." },
          { q: "هل تبيعون بالجملة؟", a: `نعم، لمحلات الإكسسوارات الحريمي والبوتيكات والبيع أونلاين. راسلونا على واتساب أو على ${site.email} بالتصميمات والألوان والكميات، ونرد عليكم بأسعار الجملة.` },
          { q: "هل عندكم محل أحزمة في القاهرة؟", a: `نعم، محلنا في ${site.addressAr}، مفتوح ${site.shopHours.ar}: يمكنكِ زيارته ورؤية الأحزمة والشراء، أو الطلب من الموقع بتوصيل لكل محافظات مصر واستلام طلبكِ من المحل مجانًا.` },
          { q: "هل عندكم حزام رفيع؟", a: "أحزمتنا كلها أحزمة وسط عريضة. أقربها للحزام الرفيع هو الحزام العريض برباط رفيع: عرضه 10 سم ورباطه رفيع، فيحدد الخصر بهدوء على الفستان المجسّم والأقمشة الخفيفة." },
        ],
      },
      {
        t: "التواصل",
        items: [{ q: "متى يمكنني التواصل معكم؟", a: `على واتساب أو بالهاتف ${site.supportHours.ar}.` }],
      },
    ]
  : [
      {
        t: "Orders and delivery",
        items: [
          { q: "How much is shipping?", a: `Standard shipping is EGP ${std} to any governorate and free on orders of EGP ${free} or more. Express is EGP ${exp}: it arrives the day after we confirm the order in most areas of Cairo and Giza, and on a date we agree with you elsewhere.` },
          homeCopy.en.faq[0]!,
          homeCopy.en.faq[1]!,
          { q: "Can I change or cancel my order?", a: "Yes, free of charge at any time before it ships. Message us on WhatsApp with your order number." },
          { q: "How do I use a promo code?", a: "Type it in the promo code field in the cart before you place the order; the discount shows in the total at once." },
        ],
      },
      {
        t: "Returns and exchanges",
        items: [
          homeCopy.en.faq[2]!,
          { q: "Do I pay for return shipping?", a: "No, we pay the shipping for returns and exchanges." },
        ],
      },
      {
        t: "Waist belts and sizes",
        items: [
          homeCopy.en.faq[3]!,
          homeCopy.en.faq[4]!,
          { q: "Do the belts have a warranty?", a: "Yes, every belt has a one-year warranty against manufacturing defects from delivery: we repair or replace it free of charge. Message us on WhatsApp with a photo of the defect." },
          { q: "How do I look after my waist belt?", a: "Wipe it with a soft, slightly damp cloth, then dry it. Do not machine-wash or iron it. Store it loosely rolled in a fabric bag, away from damp and sun." },
          { q: "Do you make natural leather belts to measure?", a: "Yes, in Cairo and Giza: a member of our team takes your measurements and shows you the leathers, and we agree on the design and price before we start." },
          { q: "What is the difference between natural leather and vegan leather?", a: "Natural leather is animal hide: heavier and more expensive, it softens and takes its own shape with use, and needs a leather conditioner from time to time. Vegan leather is a synthetic material: lighter and less expensive, with a steady colour in more colours and patterns, and a surface you wipe clean with a damp cloth. Every belt in the shop is vegan leather; natural leather is made to measure on request." },
          { q: "Are Vicuna belts corset belts?", a: "No: they are wide waist belts with no boning or wires, tied at the front so they fit your waist exactly. They give the same defined waist as a corset belt, and stay comfortable all day. The widest are the signature pattern and the wide tie belts." },
          { q: "Do you sell wholesale?", a: `Yes, to women's accessory shops, boutiques and online sellers. Message us on WhatsApp or at ${site.email} with the designs, colours and quantities, and we reply with our wholesale prices.` },
          { q: "Do you have a belt shop in Cairo?", a: `Yes, our shop is at ${site.addressEn}, open ${site.shopHours.en}: come and see the belts and buy there, or order on the website with delivery across Egypt and free pickup from the shop.` },
          { q: "Do you have thin belts?", a: "All our belts are wide waist belts. The closest to a thin belt is the thin tie belt: 10 cm wide with a thin tie, it defines the waist quietly on fitted dresses and light fabrics." },
        ],
      },
      {
        t: "Contact",
        items: [{ q: "When can I reach you?", a: `On WhatsApp or by phone, ${site.supportHours.en}.` }],
      },
    ];
  return groups;
}
