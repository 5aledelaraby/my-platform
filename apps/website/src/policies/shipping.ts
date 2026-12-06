// Shipping fees, delivery times and payment. Every number comes from site.ts or @platform/commerce.
// Late delivery (Consumer Protection Law 181/2018, Art. 40): free cancellation and a full refund.
// English, and Arabic since 2026-12-06 (owner, ADR 0023): the same facts in both; keep them in step.
import { site } from "../site.ts";
import { contactHtml, fees, policyPath } from "./shared.ts";
import type { PolicyDoc } from "./shared.ts";

export const shippingEn: PolicyDoc = {
  title: "Shipping and delivery",
  description: `Vicuna shipping fees, free shipping from EGP ${fees.freeOver}, delivery across Egypt in ${site.deliveryDays} working days, and payment.`,
  html: `
<p class="policy-summary"><b>In short:</b> we deliver to every governorate in Egypt within ${site.deliveryDays} working days; standard shipping is EGP ${fees.standard} and free on orders of EGP ${fees.freeOver} or more; pay on delivery, or online by card or PayPal.</p>

<h2>Shipping fees</h2>
<table>
<thead><tr><th>Shipping</th><th>Cost</th></tr></thead>
<tbody>
<tr><td>Standard, to any governorate</td><td>EGP ${fees.standard}</td></tr>
<tr><td>Standard, orders of EGP ${fees.freeOver} or more after discount</td><td>Free</td></tr>
<tr><td>Express: next day in most areas of Cairo and Giza</td><td>EGP ${fees.express}</td></tr>
<tr><td>Pickup from our shop in Nasr City</td><td>Free</td></tr>
</tbody>
</table>
<p>The cart shows the shipping fee and the total before you send the order, and we add no fees to that total on delivery.</p>

<h2>Delivery time</h2>
<p>We deliver to every governorate in Egypt within ${site.deliveryDays} working days of confirming the order. Express delivery arrives the day after we confirm the order in the areas of Cairo and Giza listed on our <a href="/cairo/">Cairo and Giza</a> page; elsewhere, its date is agreed with you when we confirm the order. Pickup is from our shop at ${site.addressEn}; we call you when your order is ready. Custom sizes are made to order and may take longer; we tell you how long before we start.</p>
<p>If your order does not arrive on the agreed date, or within ${site.lateDeliveryDays} days when no date was agreed, you may cancel it and get back everything you paid, and we cover all shipping and return costs.</p>

<h2>Payment</h2>
<ul>
<li><b>Cash on delivery:</b> you pay the courier when the order arrives, or us if you pick it up.</li>
<li><b>Card or PayPal (when shown in the cart):</b> after you place the order you pay the total in US dollars by Visa or Mastercard or with a PayPal account, through PayPal, at an exchange rate we set; you see the dollar amount before you pay. PayPal's fees are on us.</li>
</ul>
<p>We never ask for or keep card or bank account numbers.</p>

<h2>Tracking your order</h2>
<p>Once the order is confirmed we message you on WhatsApp with the shipping date, and the courier calls you before delivery. For any question about your order, message us with your order number:</p>
${contactHtml("en", "Hello Vicuna, I have a question about my order number:")}

<p>Returns, exchanges and refunds: <a href="${policyPath("en", "returns")}">returns and exchanges</a>.</p>
`,
};

export const shippingAr: PolicyDoc = {
  title: "الشحن والتوصيل",
  description: `مصاريف الشحن في فيكونا، والشحن المجاني من ${fees.freeOver} جنيه، والتوصيل لكل محافظات مصر خلال ${site.deliveryDays} أيام عمل، وطرق الدفع.`,
  html: `
<p class="policy-summary"><b>باختصار:</b> نوصّل لكل محافظات مصر خلال ${site.deliveryDays} أيام عمل؛ الشحن العادي ${fees.standard} جنيه ومجاني للطلبات من ${fees.freeOver} جنيه، والدفع عند الاستلام أو أونلاين بالكارت أو PayPal.</p>

<h2>مصاريف الشحن</h2>
<table>
<thead><tr><th>الشحن</th><th>التكلفة</th></tr></thead>
<tbody>
<tr><td>عادي، لأي محافظة</td><td>${fees.standard} جنيه</td></tr>
<tr><td>عادي، للطلبات من ${fees.freeOver} جنيه أو أكثر بعد الخصم</td><td>مجاني</td></tr>
<tr><td>سريع: في اليوم التالي في أغلب مناطق القاهرة والجيزة</td><td>${fees.express} جنيه</td></tr>
<tr><td>الاستلام من محلنا في مدينة نصر</td><td>مجاني</td></tr>
</tbody>
</table>
<p>تعرض السلة مصاريف الشحن والإجمالي قبل إرسال الطلب، ولا نضيف أي مصاريف على هذا الإجمالي عند الاستلام.</p>

<h2>مدة التوصيل</h2>
<p>نوصّل لكل محافظات مصر خلال ${site.deliveryDays} أيام عمل من تأكيد الطلب. التوصيل السريع يصلكِ في اليوم التالي لتأكيد الطلب في مناطق القاهرة والجيزة المذكورة في صفحة <a href="/ar/cairo/">القاهرة والجيزة</a>، وفي باقي المحافظات نتفق معكِ على موعده عند تأكيد الطلب. الاستلام من محلنا في ${site.addressAr}، ونكلمكِ عندما يجهز طلبكِ. المقاسات الخاصة تُصنع حسب الطلب وقد تأخذ وقتًا أطول، ونخبركِ بالمدة قبل أن نبدأ.</p>
<p>إذا لم يصلكِ الطلب في الموعد المتفق عليه، أو خلال ${site.lateDeliveryDays} يومًا إذا لم نتفق على موعد، يمكنكِ إلغاؤه واسترداد كل ما دفعتِه، ونتحمّل نحن كل مصاريف الشحن والإرجاع.</p>

<h2>الدفع</h2>
<ul>
<li><b>الدفع عند الاستلام:</b> تدفعين لمندوب الشحن عند وصول الطلب، أو لنا إذا استلمتِه من المحل.</li>
<li><b>الكارت أو PayPal (عندما يظهر في السلة):</b> بعد إرسال الطلب تدفعين الإجمالي بالدولار الأمريكي بكارت فيزا أو ماستركارد أو بحساب PayPal، عن طريق PayPal، بسعر صرف نحدده؛ وترين المبلغ بالدولار قبل الدفع. ونتحمّل نحن رسوم PayPal.</li>
</ul>
<p>لا نطلب أبدًا أرقام الكروت أو الحسابات البنكية ولا نحتفظ بها.</p>

<h2>متابعة طلبكِ</h2>
<p>بعد تأكيد الطلب نراسلكِ على واتساب بموعد الشحن، ويتصل بكِ مندوب الشحن قبل التوصيل. لأي سؤال عن طلبكِ، راسلينا برقم الطلب:</p>
${contactHtml("ar", "أهلاً فيكونا، عندي سؤال عن طلبي رقم:")}

<p>الاسترجاع والاستبدال واسترداد المبلغ: <a href="${policyPath("ar", "returns")}">الاسترجاع والاستبدال</a>.</p>
`,
};
