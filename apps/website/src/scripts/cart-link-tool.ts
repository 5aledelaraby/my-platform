// The cart-link tool (/ar/tools/cart-link/, ADR 0021): the owner picks belts and quantities; the page builds the cart
// link (lib/cart-link.ts) and the message to send with it. Quantities follow the cart's own limits and the live stock
// (the same /api/stock the site Worker reads), so a link never asks for more than the cart would take. Nothing is stored.
import { LIMITS, SHIPPING, formatEgp, lookupProduct, remainingQuantity, shippingCost } from "@platform/commerce";
import { LINK_SOURCES, cartLink } from "../lib/cart-link.ts";
import type { LinkItem, LinkSource } from "../lib/cart-link.ts";
import type { Lang } from "../site.ts";

const root = document.querySelector<HTMLElement>("[data-cart-link-tool]");
if (root) init(root);

function init(root: HTMLElement): void {
  const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel);
  const rows = [...root.querySelectorAll<HTMLElement>("[data-belt]")];
  const summary = $<HTMLElement>("[data-summary]")!;
  const linkBox = $<HTMLInputElement>("[data-link]")!;
  const copyLink = $<HTMLButtonElement>("[data-copy-link]")!;
  const copyMessage = $<HTMLButtonElement>("[data-copy-message]")!;
  const whatsapp = $<HTMLAnchorElement>("[data-whatsapp]")!;
  const open = $<HTMLAnchorElement>("[data-open]")!;
  const source = $<HTMLSelectElement>("[data-source]")!;
  const lines: LinkItem[] = [];
  let stock: Map<string, number> | undefined;

  const linkLang = (): Lang => ($<HTMLInputElement>('input[name="link-lang"]:checked')?.value === "en" ? "en" : "ar");
  const linkSource = (): LinkSource | undefined => LINK_SOURCES.find((s) => s === source.value);
  const quantityOf = (id: string) => lines.find((l) => l.id === id)?.quantity ?? 0;

  function message(link: string, count: number): string {
    return linkLang() === "ar"
      ? `أهلاً بيكي، ده لينك طلبك من فيكونا:\n${link}\nافتحيه هتلاقي ${count === 1 ? "حزام الوسط" : "أحزمة الوسط"} في السلة، اكتبي اسمك ورقمك وعنوانك واضغطي «إتمام الطلب».`
      : `Hello! Here is your Vicuna order link:\n${link}\nOpen it and your ${count === 1 ? "belt is" : "belts are"} already in the cart: add your name, phone and address and tap "Checkout".`;
  }

  function render(): void {
    for (const row of rows) {
      const id = row.dataset["belt"]!;
      const qty = quantityOf(id);
      row.querySelector("[data-qty]")!.textContent = String(qty);
      row.querySelector<HTMLButtonElement>("[data-minus]")!.disabled = qty === 0;
      row.querySelector<HTMLButtonElement>("[data-plus]")!.disabled = remainingQuantity(lines, id, stock) === 0;
    }
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const empty = count === 0;
    const link = empty ? "" : cartLink(linkLang(), lines, linkSource());
    if (empty) summary.textContent = "اختار حزام وسط واحد على الأقل.";
    else {
      const net = lines.reduce((n, l) => n + (lookupProduct(l.id)?.unitPrice ?? 0) * l.quantity, 0);
      const ship = shippingCost(net, "standard", SHIPPING);
      summary.textContent = `${count === 1 ? "حزام وسط واحد" : count === 2 ? "حزامين" : `${count} أحزمة`}: ${formatEgp(net)} جنيه، ${ship === 0 ? "والشحن مجاني" : `+ شحن ${formatEgp(ship)} جنيه`}`;
    }
    linkBox.value = link;
    copyLink.disabled = empty;
    copyMessage.disabled = empty;
    for (const a of [whatsapp, open]) a.setAttribute("aria-disabled", String(empty));
    whatsapp.href = empty ? "https://wa.me/" : `https://wa.me/?text=${encodeURIComponent(message(link, count))}`;
    open.href = link || "/ar/collections/vicuna-belts/";
  }

  root.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    const row = button?.closest<HTMLElement>("[data-belt]");
    if (!button || !row) return;
    const id = row.dataset["belt"]!;
    const line = lines.find((l) => l.id === id);
    if (button.hasAttribute("data-plus") && remainingQuantity(lines, id, stock) > 0) {
      if (line) line.quantity += 1;
      else lines.push({ id, quantity: 1 });
    } else if (button.hasAttribute("data-minus") && line) {
      line.quantity -= 1;
      if (line.quantity === 0) lines.splice(lines.indexOf(line), 1);
    }
    render();
  });

  async function copy(text: string, button: HTMLButtonElement): Promise<void> {
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "اتنسخ";
    } catch {
      // No clipboard access (an old browser or a refused permission): show the text selected, to copy by hand.
      linkBox.value = text.replace(/\n/g, " ");
      linkBox.select();
      button.textContent = "انسخه من المربع";
    }
    setTimeout(() => {
      button.textContent = label;
      render();
    }, 2500);
  }

  copyLink.addEventListener("click", () => void copy(linkBox.value, copyLink));
  copyMessage.addEventListener("click", () => void copy(message(linkBox.value, lines.reduce((n, l) => n + l.quantity, 0)), copyMessage));
  $<HTMLButtonElement>("[data-clear]")!.addEventListener("click", () => {
    lines.splice(0, lines.length);
    render();
  });
  root.addEventListener("change", render);

  // Live stock (capped by the API at the most one order may take): sold-out belts are greyed out and a short stock shows
  // how many are left. Without an answer, the cart's limits still apply.
  fetch("/api/stock", { headers: { Accept: "application/json" } })
    .then((res) => (res.ok ? (res.json() as Promise<{ stock?: Record<string, number> }>) : null))
    .then((data) => {
      if (!data?.stock) return;
      stock = new Map(Object.entries(data.stock));
      for (const row of rows) {
        const left = stock.get(row.dataset["belt"]!);
        if (left === undefined) continue;
        row.classList.toggle("out", left === 0);
        row.querySelector("[data-stock]")!.textContent = left === 0 ? "· نفد" : left < LIMITS.maxQuantityPerItem ? `· فاضل ${left}` : "· متاح";
      }
      // A belt already picked may have run out: keep what the stock allows.
      for (const line of [...lines]) {
        const others = lines.filter((l) => l !== line);
        line.quantity = Math.min(line.quantity, remainingQuantity(others, line.id, stock));
        if (line.quantity === 0) lines.splice(lines.indexOf(line), 1);
      }
      render();
    })
    .catch(() => undefined);

  render();
}
