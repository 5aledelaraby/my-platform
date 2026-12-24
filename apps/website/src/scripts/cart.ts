// Global cart: state in localStorage, drawer UI, checkout via POST /api/orders.
// Prices shown here are for display only. The server recalculates everything from the catalogue.
import { LIMITS, SHIPPING, calculateTotals, formatEgp, formatUsd, isUsdRate, lookupProduct, normalizeEgyptianMobile, normalizePromoCode, promoAmountFor, remainingQuantity, toUsdCents, untilFreeShipping } from "@platform/commerce";
import type { CartLine, ShippingMethod } from "@platform/commerce";
import { getProduct, productName, thumbOf } from "../store.ts";
import { ADD_PARAM, parseAddParam } from "../lib/cart-link.ts";
import type { Lang } from "../site.ts";
import { consent, track } from "./tracking.ts";

interface Line { id: string; quantity: number }

const KEY = "vicuna-cart-v1";
const ORDER_KEY = "vicuna-last-order";
const API_URL = (import.meta.env.PUBLIC_API_URL as string | undefined) ?? "/api/orders";
const PROMO_URL = API_URL.replace(/\/orders\/?$/, "/promo");
const PAYPAL_CONFIG_URL = API_URL.replace(/\/orders\/?$/, "/paypal/config");
const lang: Lang = document.documentElement.lang === "en" ? "en" : "ar";

const T = {
  ar: {
    cur: "جنيه", free: "مجاني",
    toFree: (n: string) => `فاضلك ${n} وتاخدي الشحن مجاني`, isFree: "الشحن على طلبك مجاني", remove: "حذف", sending: "جاري الإرسال...", submit: "تأكيد الطلب",
    subtotal: "إجمالي الأحزمة", discount: "كود الخصم", shipping: "الشحن", total: "الإجمالي",
    promoApply: "تطبيق", promoRemove: "إزالة الكود", promoChecking: "جاري التحقق...",
    promoApplied: (code: string, amount: string, total: string) => `تم تطبيق الكود ${code}: خصم ${amount}. الإجمالي الآن ${total}.`,
    invalid_promo: "الكود ده غير صحيح.", promo_expired: "الكود ده انتهت مدته.", promo_used_up: "الكود ده خلص عدد مرات استخدامه.",
    promo_min_subtotal: (min: string) => `الكود ده لطلبات الأحزمة من ${min} أو أكثر.`, promoFail: "تعذّر التحقق من الكود. جرّبي تاني.",
    promo_min_unknown: "قيمة الأحزمة في السلة أقل من الحد الأدنى للكود ده.",
    promoFix: "راجعي كود الخصم.",
    required: "مطلوب", too_short: "قصير جدًا", too_long: "طويل جدًا", invalid_phone: "رقم موبايل مصري غير صحيح",
    invalid_governorate: "اختاري المحافظة", fail: "تعذر إرسال الطلب. جرّبي تاني بعد شوية، أو اطلبي على واتساب.",
    busy: "الخدمة مشغولة، جرّبي تاني بعد ثواني.", fix: "راجعي الخانات المميزة.", qtyMax: "أقصى كمية",
    full: `وصلتِ للحد الأقصى للطلب الواحد (${LIMITS.maxTotalQuantity} حزام أو ${LIMITS.maxDistinctItems} منتج مختلف). للكميات الأكبر كلمينا على واتساب.`,
    items: "في مشكلة في منتجات السلة. راجعي الكميات أو احذفي المنتج وأضيفيه تاني.",
    soldOut: "بعض المنتجات نفدت أو المتاح منها أقل، فعدّلنا السلة. راجعيها وأكّدي الطلب تاني.", soldOutBtn: "نفدت الكمية", soldOutNote: "نفدت الكمية حاليًا. كلمينا على واتساب نبلغك أول ما يتوفر.",
    trimmed: "عدّلنا بعض الكميات في السلة على حسب المتاح.",
    added: "اتضاف للسلة", notAdded: "مش متاح نضيف أكتر من المنتج ده",
    usd: "المبلغ اللي هيتخصم",
  },
  en: {
    cur: "EGP", free: "Free",
    toFree: (n: string) => `Add ${n} more for free delivery`, isFree: "Delivery on your order is free", remove: "Remove", sending: "Sending...", submit: "Place order",
    subtotal: "Belts subtotal", discount: "Promo code", shipping: "Shipping", total: "Total",
    promoApply: "Apply", promoRemove: "Remove code", promoChecking: "Checking...",
    promoApplied: (code: string, amount: string, total: string) => `Code ${code} applied: ${amount} off. Your total is now ${total}.`,
    invalid_promo: "This code is not valid.", promo_expired: "This code has expired.", promo_used_up: "This code has been used the maximum number of times.",
    promo_min_subtotal: (min: string) => `This code is for belt orders of ${min} or more.`, promoFail: "We could not check the code. Please try again.",
    promo_min_unknown: "The belts in your cart are below this code's minimum.",
    promoFix: "Please check the promo code.",
    required: "Required", too_short: "Too short", too_long: "Too long", invalid_phone: "Not a valid Egyptian mobile number",
    invalid_governorate: "Choose a governorate", fail: "We could not send the order. Please try again shortly, or order on WhatsApp.",
    busy: "The service is busy, please try again in a few seconds.", fix: "Please check the highlighted fields.", qtyMax: "Maximum quantity",
    full: `You have reached the limit for one order (${LIMITS.maxTotalQuantity} belts or ${LIMITS.maxDistinctItems} different products). For larger orders, contact us on WhatsApp.`,
    items: "There is a problem with the items in your cart. Check the quantities, or remove the product and add it again.",
    soldOut: "Some items sold out or have fewer left, so we updated your cart. Please check it and place the order again.", soldOutBtn: "Sold out", soldOutNote: "Sold out for now. Message us on WhatsApp and we will tell you when it is back.",
    trimmed: "We adjusted some quantities in your cart to what is available.",
    added: "Added to your cart", notAdded: "We cannot add more of this item",
    usd: "Amount charged",
  },
}[lang];

function load(): Line[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const stored = raw
      .filter((l): l is Line => typeof l === "object" && l !== null && typeof (l as Line).id === "string" && Number.isInteger((l as Line).quantity))
      .filter((l) => lookupProduct(l.id) !== undefined && l.quantity > 0);
    // Merge duplicate rows and trim to the same limits the API enforces (old or edited storage may break them).
    const clean: Line[] = [];
    for (const l of stored) {
      const take = Math.min(l.quantity, remainingQuantity(clean, l.id));
      if (take <= 0) continue;
      const existing = clean.find((c) => c.id === l.id);
      if (existing) existing.quantity += take;
      else clean.push({ id: l.id, quantity: take });
    }
    return clean;
  } catch {
    return [];
  }
}
let lines: Line[] = load();
/**
 * Tracked products only. The page does not ask for the stock when it loads (owner, 2026-10-18): the site Worker already
 * hides sold-out belts, and if a belt sells out meanwhile, the order API refuses it and its reply fills this in.
 */
let stock: Map<string, number> | undefined;

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* storage unavailable: the cart still works for this page view */
  }
}

const $ = <T extends HTMLElement>(sel: string): T | null => document.querySelector<T>(sel);
const dialog = $<HTMLDialogElement>("#cart");
const linesEl = $("#cart-lines");
const totalsEl = $("#cart-totals");
const emptyEl = $("#cart-empty");
const form = $<HTMLFormElement>("#checkout");
const statusEl = $("#checkout-status");
const submitBtn = $<HTMLButtonElement>("#checkout-submit");
const limitEl = $("#cart-limit");
const actionsEl = $("#cart-actions");
/** The drawer first shows the cart; the delivery form appears only after "Checkout". */
let step: "cart" | "checkout" = "cart";

/** PayPal (ADR 0014): shown only when the API says it is on; the dollar figure here is a preview, the API decides. */
let paypal: { usdRate: number } | null = null;
let paypalAsked = false;

/** The PayPal choice is hidden until the API confirms PayPal is on (asked once, when the checkout form opens). */
async function loadPaypal(): Promise<void> {
  if (paypalAsked) return;
  paypalAsked = true;
  try {
    const res = await fetch(PAYPAL_CONFIG_URL, { headers: { Accept: "application/json" } });
    const data = (await res.json()) as { enabled?: unknown; usdRate?: unknown };
    if (res.ok && data.enabled === true && isUsdRate(data.usdRate)) {
      paypal = { usdRate: data.usdRate };
      form?.querySelectorAll<HTMLElement>("[data-paypal-option]").forEach((e) => (e.hidden = false));
      render();
    }
  } catch {
    /* PayPal stays hidden: cash on delivery still works */
  }
}

const paymentMethod = (): string => form?.querySelector<HTMLInputElement>('input[name="paymentMethod"]:checked')?.value ?? "cod";

/** A code the API accepted (preview only; the API checks it again when the order is sent). */
let promo: { code: string; amount: number; minSubtotal: number } | null = null;
const promoInput = $<HTMLInputElement>("#promo-input");
const promoBtn = $<HTMLButtonElement>("[data-apply-promo]");
const promoMsg = $("#promo-msg");

const money = (v: number): string => `${formatEgp(v)} ${T.cur}`;
const cartLines = (): CartLine[] =>
  lines.flatMap((l) => {
    const p = lookupProduct(l.id);
    return p ? [{ unitPrice: p.unitPrice, quantity: l.quantity }] : [];
  });
const shippingMethod = (): ShippingMethod => {
  const v = form?.querySelector<HTMLInputElement>('input[name="shippingMethod"]:checked')?.value;
  return v === "express" || v === "pickup" ? v : "standard";
};

/** Pickup needs no governorate or address: hide those fields (and their errors) and show the pickup note; express shows its own. */
function syncPickup(): void {
  const pickup = shippingMethod() === "pickup";
  form?.querySelectorAll<HTMLElement>("[data-delivery-only]").forEach((e) => (e.hidden = pickup));
  form?.querySelectorAll<HTMLElement>("[data-pickup-only]").forEach((e) => (e.hidden = !pickup));
  form?.querySelectorAll<HTMLElement>("[data-express-only]").forEach((e) => (e.hidden = shippingMethod() !== "express"));
  if (pickup) ["customer.governorate", "customer.address"].forEach((f) => fieldError(f, undefined));
}

function el(tag: string, cls?: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function setQty(id: string, quantity: number): void {
  trimmedNotice = false;
  const current = lines.find((l) => l.id === id)?.quantity ?? 0;
  const next = Math.min(quantity, current + remainingQuantity(lines, id, stock));
  lines = next <= 0 ? lines.filter((l) => l.id !== id) : lines.map((l) => (l.id === id ? { ...l, quantity: next } : l));
  save();
  render();
}

export function addToCart(id: string, from?: HTMLElement): void {
  if (!lookupProduct(id)) return;
  trimmedNotice = false;
  const added = remainingQuantity(lines, id, stock) > 0;
  if (added) {
    const existing = lines.find((l) => l.id === id);
    if (existing) existing.quantity += 1;
    else lines.push({ id, quantity: 1 });
    save();
  }
  render();
  // The first time in a visit, the cart opens for a moment so she sees where her belt went, then closes by
  // itself (unless she touches it). After that, a small notice offers the cart and she keeps shopping.
  if (added && peekCart()) {
    /* the cart is showing */
  } else showToast(id, added);
  if (added) {
    flyToBag(from);
    bumpCount();
    const p = getProduct(id);
    track({ type: "add_to_cart", item: { id, name: p ? productName(lang, p) : id, price: lookupProduct(id)?.unitPrice } });
  }
}

/** A small copy of the product photo glides into the bag button (skipped when motion is reduced). */
function flyToBag(from?: HTMLElement): void {
  const source = from?.closest(".card, .product")?.querySelector<HTMLImageElement>("img");
  const bag = document.querySelector<HTMLElement>(".bag-btn");
  if (!source || !bag || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const a = source.getBoundingClientRect();
  const b = bag.getBoundingClientRect();
  if (a.width === 0 || b.width === 0) return;
  const ghost = source.cloneNode() as HTMLImageElement;
  ghost.removeAttribute("srcset");
  ghost.className = "fly";
  const size = Math.min(a.width, a.height, 160);
  Object.assign(ghost.style, { left: `${a.left + (a.width - size) / 2}px`, top: `${a.top + (a.height - size) / 2}px`, width: `${size}px`, height: `${size}px` });
  document.body.append(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  ghost
    .animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(.18)`, opacity: 0.4 },
      ],
      { duration: 650, easing: "cubic-bezier(.5, 0, .2, 1)" },
    )
    .finished.catch(() => undefined)
    .finally(() => ghost.remove());
}

const toast = document.getElementById("cart-toast");
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(id: string, added: boolean): void {
  const product = getProduct(id);
  if (!toast || !product) return;
  const img = toast.querySelector<HTMLImageElement>("img");
  if (img) img.src = thumbOf(product);
  const title = toast.querySelector("[data-toast-title]");
  if (title) title.textContent = added ? `✓ ${T.added}` : T.notAdded;
  const name = toast.querySelector("[data-toast-name]");
  if (name) name.textContent = productName(lang, product);
  toast.hidden = false;
  toast.classList.remove("show");
  void toast.offsetWidth; // restart the entrance animation
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 4500);
}

function hideToast(): void {
  clearTimeout(toastTimer);
  if (toast) toast.hidden = true;
}

function bumpCount(): void {
  document.querySelectorAll<HTMLElement>("[data-cart-count]").forEach((b) => {
    b.classList.remove("bump");
    void b.offsetWidth;
    b.classList.add("bump");
  });
}

function render(): void {
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  document.querySelectorAll("[data-cart-count]").forEach((b) => {
    b.textContent = String(count);
    b.toggleAttribute("hidden", count === 0);
  });
  if (!linesEl || !totalsEl || !emptyEl || !form) return;
  linesEl.replaceChildren();
  emptyEl.toggleAttribute("hidden", count > 0);
  form.toggleAttribute("hidden", count === 0 || step !== "checkout");
  actionsEl?.toggleAttribute("hidden", count === 0 || step === "checkout");
  totalsEl.toggleAttribute("hidden", count === 0);

  for (const l of lines) {
    const product = getProduct(l.id);
    if (!product) continue;
    const name = productName(lang, product);
    const row = el("div", "cart-line");
    const img = document.createElement("img");
    img.src = thumbOf(product);
    img.alt = "";
    img.width = 64;
    img.height = 64;
    const info = el("div", "cart-info");
    info.append(el("b", undefined, name), el("span", "muted", money((lookupProduct(l.id)?.unitPrice ?? 0))));
    const qty = el("div", "cart-qty");
    const minus = el("button", undefined, "−") as HTMLButtonElement;
    const plus = el("button", undefined, "+") as HTMLButtonElement;
    minus.type = plus.type = "button";
    minus.setAttribute("aria-label", `- ${name}`);
    plus.setAttribute("aria-label", `+ ${name}`);
    minus.addEventListener("click", () => setQty(l.id, l.quantity - 1));
    plus.addEventListener("click", () => setQty(l.id, l.quantity + 1));
    plus.disabled = remainingQuantity(lines, l.id, stock) === 0;
    qty.append(minus, el("span", undefined, String(l.quantity)), plus);
    const rm = el("button", "link", T.remove) as HTMLButtonElement;
    rm.type = "button";
    rm.addEventListener("click", () => setQty(l.id, 0));
    row.append(img, info, qty, rm);
    linesEl.append(row);
  }

  if (limitEl) {
    const full = lines.length > 0 && remainingQuantity(lines, "") === 0;
    const notice = full ? T.full : trimmedNotice ? T.trimmed : "";
    limitEl.textContent = notice;
    limitEl.toggleAttribute("hidden", notice === "");
  }

  const t = currentTotals();
  totalsEl.replaceChildren();
  const add = (label: string, value: string, strong = false): void => {
    const r = el("div", strong ? "tot strong" : "tot");
    r.append(el("span", undefined, label), el("span", undefined, value));
    totalsEl.append(r);
  };
  add(T.subtotal, money(t.subtotal));
  if (t.discount > 0) add(`${T.discount} (${promo?.code ?? ""})`, `- ${money(t.discount)}`);
  add(T.shipping, t.shipping === 0 ? T.free : money(t.shipping));
  add(T.total, money(t.total), true);
  // Free standard delivery from SHIPPING.freeOver: say how far the cart is from it (or that it is reached).
  if (shippingMethod() === "standard") {
    const left = untilFreeShipping(t.net, "standard", SHIPPING);
    totalsEl.append(el("p", "tot-free", left > 0 ? T.toFree(money(left)) : T.isFree));
  }
  const payingPaypal = paypal !== null && paymentMethod() === "paypal";
  if (payingPaypal) add(T.usd, `$${formatUsd(toUsdCents(t.total, paypal!.usdRate))}`);
  form.querySelectorAll<HTMLElement>("[data-paypal-only]").forEach((e) => (e.hidden = !payingPaypal));
  renderPromo(t);
}

/** Totals with the applied code, if the belts subtotal still reaches the code's minimum. */
function currentTotals(): ReturnType<typeof calculateTotals> {
  const base = calculateTotals(cartLines(), shippingMethod(), SHIPPING);
  const amount = promo ? promoAmountFor(promo, base.subtotal) : 0;
  return amount > 0 ? calculateTotals(cartLines(), shippingMethod(), SHIPPING, amount) : base;
}

// The phone keyboard covers half the screen: keep the field being typed in visible above it.
form?.addEventListener("focusin", (e) => {
  const el = e.target as HTMLElement;
  if (!el.matches("input:not([type=radio]), select, textarea") || matchMedia("(pointer: fine)").matches) return;
  setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 280);
});

function renderPromo(t: ReturnType<typeof calculateTotals>): void {
  const box = document.querySelector<HTMLDetailsElement>("[data-promo-box]");
  if (box && promo) box.open = true;
  if (!promoMsg || !promoBtn || !promoInput) return;
  if (!promo) {
    promoBtn.textContent = T.promoApply;
    promoInput.disabled = false;
    return;
  }
  promoInput.value = promo.code;
  promoInput.disabled = true;
  promoBtn.textContent = T.promoRemove;
  promoMsg.className = "muted";
  promoMsg.textContent =
    t.discount > 0 ? T.promoApplied(promo.code, money(t.discount), money(t.total)) : T.promo_min_subtotal(money(promo.minSubtotal));
}

function setPromoError(code: string): void {
  const min = promo?.minSubtotal;
  promo = null;
  if (promoMsg) {
    promoMsg.className = "err";
    if (code === "promo_min_subtotal") promoMsg.textContent = min !== undefined ? T.promo_min_subtotal(money(min)) : T.promo_min_unknown;
    else {
      const msg = (T as unknown as Record<string, unknown>)[code];
      promoMsg.textContent = typeof msg === "string" ? msg : T.invalid_promo;
    }
  }
  render();
}

async function applyPromo(): Promise<void> {
  if (!promoInput || !promoBtn || !promoMsg) return;
  if (promo) {
    // "Remove code"
    promo = null;
    promoInput.value = "";
    promoMsg.textContent = "";
    render();
    return;
  }
  const code = normalizePromoCode(promoInput.value);
  if (!code) {
    setPromoError("invalid_promo");
    return;
  }
  promoBtn.disabled = true;
  promoMsg.className = "muted";
  promoMsg.textContent = T.promoChecking;
  try {
    const res = await fetch(`${PROMO_URL}?code=${encodeURIComponent(code)}`, { headers: { Accept: "application/json" } });
    const data = (await res.json().catch(() => ({}))) as { code?: unknown; amount?: unknown; minSubtotal?: unknown; error?: unknown };
    if (res.ok && typeof data.code === "string" && typeof data.amount === "number" && typeof data.minSubtotal === "number") {
      promo = { code: data.code, amount: data.amount, minSubtotal: data.minSubtotal };
      render();
    } else if (res.status === 422 && typeof data.error === "string") {
      setPromoError(data.error);
    } else {
      promoMsg.className = "err";
      promoMsg.textContent = T.promoFail;
    }
  } catch {
    promoMsg.className = "err";
    promoMsg.textContent = T.promoFail;
  }
  promoBtn.disabled = false;
}

let peekTimer: ReturnType<typeof setTimeout> | undefined;
function peekCart(): boolean {
  try {
    if (sessionStorage.getItem("vicuna-cart-peeked") === "1") return false;
    sessionStorage.setItem("vicuna-cart-peeked", "1");
  } catch {
    return false;
  }
  if (!dialog) return false;
  openCart();
  const stop = () => clearTimeout(peekTimer);
  dialog.addEventListener("pointerdown", stop, { once: true });
  dialog.addEventListener("keydown", stop, { once: true });
  peekTimer = setTimeout(() => {
    if (dialog.open && step === "cart") dialog.close();
  }, 2200);
  return true;
}

function openCart(): void {
  hideToast();
  if (dialog && !dialog.open) {
    step = "cart";
    render();
    dialog.showModal();
  }
}

function goToCheckout(): void {
  step = "checkout";
  void loadPaypal();
  track({ type: "begin_checkout", value: currentTotals().total, items: lines.map((l) => ({ id: l.id, name: ((p) => (p ? productName(lang, p) : l.id))(getProduct(l.id)), quantity: l.quantity, price: lookupProduct(l.id)?.unitPrice })) });
  render();
  // On a phone, do not pop the keyboard up straight away: show the form from its top and let the customer tap.
  if (matchMedia("(pointer: fine)").matches) form?.querySelector<HTMLInputElement>('[name="customer.name"]')?.focus();
  else form?.scrollIntoView({ block: "start" });
}

function fieldError(name: string, code: string | undefined): void {
  const input = form?.querySelector<HTMLElement>(`[name="${name}"]`);
  const msg = form?.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
  input?.toggleAttribute("aria-invalid", code !== undefined);
  const text = code ? (T as unknown as Record<string, unknown>)[code] : "";
  if (msg) msg.textContent = typeof text === "string" ? text : T.required;
}

/** After a failed submit, take the keyboard and screen reader to the first field that needs fixing. */
function focusFirstInvalid(): void {
  const first = form?.querySelector<HTMLElement>("[aria-invalid]");
  first?.closest("details")?.setAttribute("open", "");
  first?.focus();
}

const FIELDS = ["customer.name", "customer.phone", "customer.governorate", "customer.address", "customer.notes"] as const;
const val = (name: string): string => (form?.elements.namedItem(name) as HTMLInputElement | null)?.value.trim() ?? "";

function clientErrors(): Record<string, string> {
  const e: Record<string, string> = {};
  if (val("customer.name").length < LIMITS.name.min) e["customer.name"] = val("customer.name") ? "too_short" : "required";
  if (!val("customer.phone")) e["customer.phone"] = "required";
  else if (!normalizeEgyptianMobile(val("customer.phone"))) e["customer.phone"] = "invalid_phone";
  if (shippingMethod() === "pickup") return e;
  if (!val("customer.governorate")) e["customer.governorate"] = "invalid_governorate";
  if (val("customer.address").length < LIMITS.address.min) e["customer.address"] = val("customer.address") ? "too_short" : "required";
  return e;
}

/**
 * The number of the order being sent. The same order sent again (its answer got lost on a weak connection) keeps the
 * number, and the API answers with the order it already stored instead of storing a second one; anything changed in the
 * order gives a new number. Kept in memory only.
 */
let lastSent: { order: string; id: string } | null = null;
function requestId(order: string): string {
  if (lastSent?.order !== order) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    lastSent = { order, id };
  }
  return lastSent.id;
}

async function submit(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  if (!form || !submitBtn || !statusEl || lines.length === 0 || submitBtn.disabled) return;
  statusEl.textContent = "";
  const errs = clientErrors();
  FIELDS.forEach((f) => fieldError(f, errs[f]));
  if (Object.keys(errs).length > 0) {
    statusEl.textContent = T.fix;
    focusFirstInvalid();
    return;
  }
  // A code typed but not applied yet: check it now instead of silently ordering at full price.
  if (!promo && promoInput && promoInput.value.trim() !== "") {
    await applyPromo();
    if (!promo) {
      statusEl.textContent = T.promoFix;
      promoInput.focus();
      return;
    }
  }
  const radio = (n: string): string => form.querySelector<HTMLInputElement>(`input[name="${n}"]:checked`)?.value ?? "";
  const notes = val("customer.notes");
  const body = {
    items: lines,
    customer: {
      name: val("customer.name"),
      phone: val("customer.phone"),
      // Pickup orders carry no governorate or address.
      ...(shippingMethod() === "pickup" ? {} : { governorate: val("customer.governorate"), address: val("customer.address") }),
      ...(notes ? { notes } : {}),
    },
    shippingMethod: shippingMethod(),
    paymentMethod: radio("paymentMethod") || "cod",
    // Only a code that applies right now (the minimum may no longer be reached after the cart changed).
    ...(promo && currentTotals().discount > 0 ? { promoCode: promo.code } : {}),
    website: val("website"),
    // The order's Purchase event also goes to Meta from the server, unless the visitor turned the tags off in "Cookie settings".
    ...(consent() === "granted" ? { consent: true } : {}),
  };
  submitBtn.disabled = true;
  submitBtn.textContent = T.sending;
  try {
    const res = await fetch(API_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, requestId: requestId(JSON.stringify(body)) }) });
    const data = (await res.json().catch(() => ({}))) as {
      order?: unknown;
      errors?: Record<string, string>;
      items?: Array<{ id?: unknown; available?: unknown }>;
    };
    if (res.status === 201 && data.order) {
      try {
        // Only what the thank-you page shows and counts; the customer's name, phone and address are not kept in the browser.
        const o = data.order as { id?: unknown; paymentMethod?: unknown; totals?: { total?: unknown }; items?: unknown };
        const items = Array.isArray(o.items)
          ? (o.items as Array<{ productId?: unknown; quantity?: unknown; unitPrice?: unknown }>).flatMap((i) =>
              typeof i.productId === "string" && typeof i.quantity === "number" && typeof i.unitPrice === "number"
                ? [{ id: i.productId, quantity: i.quantity, price: i.unitPrice }]
                : [],
            )
          : [];
        sessionStorage.setItem(ORDER_KEY, JSON.stringify({ id: o.id, paymentMethod: o.paymentMethod, totals: { total: o.totals?.total }, items }));
      } catch {
        /* the thank-you page still shows a generic message */
      }
      lines = [];
      save();
      // English at the root (ADR 0015), Arabic under /ar/ (ADR 0017).
      location.assign(lang === "ar" ? "/ar/thanks/" : "/thanks/");
      return;
    }
    if (res.status === 409 && Array.isArray(data.items)) {
      const next = new Map(stock ?? []);
      for (const item of data.items) {
        if (typeof item?.id === "string" && typeof item?.available === "number") next.set(item.id, item.available);
      }
      applyStock(next);
      statusEl.textContent = T.soldOut;
    } else if (res.status === 422 && data.errors) {
      FIELDS.forEach((f) => fieldError(f, data.errors?.[f]));
      const itemProblem = Object.keys(data.errors).some((k) => k === "items" || k.startsWith("items["));
      const promoProblem = data.errors["promoCode"];
      if (promoProblem) setPromoError(promoProblem);
      statusEl.textContent = itemProblem ? T.items : promoProblem ? T.promoFix : T.fix;
      if (form?.querySelector("[aria-invalid]")) focusFirstInvalid();
      else if (promoProblem) promoInput?.focus();
    } else {
      statusEl.textContent = res.status === 503 || res.status === 429 ? T.busy : T.fail;
    }
  } catch {
    statusEl.textContent = T.fail;
  }
  submitBtn.disabled = false;
  submitBtn.textContent = T.submit;
}

/** Shown once after the cart was reduced to what is in stock. */
let trimmedNotice = false;

/** Reduces cart lines to the tracked stock. Returns true when something changed. */
function trimToStock(): boolean {
  if (!stock) return false;
  let changed = false;
  lines = lines.flatMap((l) => {
    const onHand = stock?.get(l.id);
    if (onHand === undefined || l.quantity <= onHand) return [l];
    changed = true;
    return onHand > 0 ? [{ id: l.id, quantity: onHand }] : [];
  });
  if (changed) save();
  return changed;
}

/** Marks sold-out products on the page: disabled add buttons, "sold out" labels. */
function markSoldOut(): void {
  if (!stock) return;
  document.querySelectorAll<HTMLElement>("[data-soldout-for]").forEach((n) => {
    const out = stock?.get(n.dataset["soldoutFor"] ?? "") === 0;
    // The words are written only here, never in the HTML (ProductCard): a belt in stock carries no "sold out" text.
    n.textContent = out ? (n.dataset["soldoutNote"] !== undefined ? T.soldOutNote : T.soldOutBtn) : "";
    n.hidden = !out;
  });
  document.querySelectorAll<HTMLButtonElement>("button[data-add]").forEach((b) => {
    const out = stock?.get(b.dataset["add"] ?? "") === 0;
    // The site Worker may have disabled the button already (sold out when the page was served): still show the label.
    if (out && b.dataset["label"] === undefined) {
      b.dataset["label"] = b.textContent ?? "";
      b.textContent = T.soldOutBtn;
    } else if (!out && b.dataset["label"] !== undefined) {
      b.textContent = b.dataset["label"];
      delete b.dataset["label"];
    }
    b.disabled = out;
  });
  // Sold-out belts are hidden (ADR 0013). The site Worker already removes them from the belts pages; this covers the
  // other pages with product cards (articles) and the case where the Worker could not read the stock.
  document.querySelectorAll<HTMLElement>(".card[data-product]").forEach((c) => {
    const out = stock?.get(c.dataset["product"] ?? "") === 0;
    c.toggleAttribute("data-sold-out", out);
    if (out) c.hidden = true;
    else if (c.hidden && !document.querySelector("[data-filter] .dot[aria-pressed='true']")) c.hidden = false;
  });
  document.querySelectorAll<HTMLAnchorElement>("a.swatch[href]").forEach((a) => {
    const id = /\/collections\/vicuna-belts\/([a-z0-9-]+)\/$/.exec(a.pathname)?.[1] ?? "";
    a.hidden = a.getAttribute("aria-current") !== "true" && stock?.get(id) === 0;
  });
}

function applyStock(next: Map<string, number>): void {
  stock = next;
  if (trimToStock()) trimmedNotice = true;
  markSoldOut();
  render();
}


document.addEventListener("click", (e) => {
  const target = (e.target as HTMLElement).closest<HTMLElement>("[data-add], [data-open-cart], [data-close-cart], [data-checkout], [data-close-toast]");
  if (!target) return;
  if (target.dataset["add"]) addToCart(target.dataset["add"], target);
  else if (target.hasAttribute("data-open-cart")) openCart();
  else if (target.hasAttribute("data-checkout")) goToCheckout();
  else if (target.hasAttribute("data-close-toast")) hideToast();
  else dialog?.close();
});
dialog?.addEventListener("click", (e) => {
  if (e.target === dialog) dialog.close();
});
form?.addEventListener("submit", (e) => void submit(e));
promoBtn?.addEventListener("click", () => void applyPromo());
promoInput?.addEventListener("keydown", (e) => {
  // Enter in the code field applies the code instead of sending the order.
  if (e.key === "Enter") {
    e.preventDefault();
    void applyPromo();
  }
});
form?.addEventListener("change", (e) => {
  const name = (e.target as HTMLInputElement).name;
  if (name === "shippingMethod") {
    syncPickup();
    render();
  } else if (name === "paymentMethod") render();
});
// The browser may restore the chosen radio when the page comes back from history.
window.addEventListener("pageshow", () => {
  syncPickup();
  render();
});
window.addEventListener("storage", (e) => {
  if (e.key === KEY) {
    lines = load();
    render();
  }
});
render();

/** A cart link (`?add=wide-tie-black` or `?add=id:2,other-id`, lib/cart-link.ts): add those belts once, clean the
 * address so a reload or a shared link does not add them again, and open the cart. */
function addFromLink(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has(ADD_PARAM)) return;
  const items = parseAddParam(url.searchParams.get(ADD_PARAM), (id) => lookupProduct(id) !== undefined);
  url.searchParams.delete(ADD_PARAM);
  history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
  let added = false;
  for (const item of items) {
    const take = Math.min(item.quantity, remainingQuantity(lines, item.id, stock));
    if (take <= 0) continue;
    const existing = lines.find((l) => l.id === item.id);
    if (existing) existing.quantity += take;
    else lines.push({ id: item.id, quantity: take });
    added = true;
    const p = getProduct(item.id);
    track({ type: "add_to_cart", item: { id: item.id, name: p ? productName(lang, p) : item.id, price: lookupProduct(item.id)?.unitPrice } });
  }
  if (!added) return;
  save();
  openCart();
}
addFromLink();
