// Visit and action notices for the owner (lib/activity.ts, owner 2026-11-16). On every page: one notice when the
// page opens, then one for each tap on WhatsApp, phone or email, a link out of the site, a button, each film played
// with sound, and copied text; the cart tells what went into it and the order form's total (2026-12-01: a link to
// another page of the site sends nothing, the next page's notice says it). Sent with sendBeacon to the site Worker, which forwards a short message to the owner's Telegram.
// Rules this file keeps:
// - Nothing is sent after the visitor chose "Reject" in Cookie settings (checked before every notice).
// - Nothing is sent from a page for the owner only (data-owner-page on <html>, Base ownerOnly: the cart-link tool).
// - Nothing is sent from a robot's browser (Googlebot, Google's URL inspection, Lighthouse, automated browsers): they are
//   not visitors, and Search Console listed the robot's notice to /_activity as a page resource that failed (2026-12-06).
// - Nothing runs while the page loads: the first notice waits for the page to finish loading and an idle moment.
// - The same action is not sent twice within 5 seconds.
import { ACTIVITY_PATH, isRobot, sourceOf } from "../lib/activity.ts";
import { TRACK_EVENT } from "./tracking.ts";
import type { TrackEvent } from "./tracking.ts";

const CONSENT_KEY = "vicuna-consent"; // tracking.ts: "denied" after "Reject" in Cookie settings
const VISIT_KEY = "vicuna-visit"; // sessionStorage: a random visit number, so the pages of one visit can be grouped

function refused(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === "denied";
  } catch {
    return false;
  }
}

function visit(): { sid: string; first: boolean } {
  try {
    const old = sessionStorage.getItem(VISIT_KEY);
    if (old) return { sid: old, first: false };
    const sid = Math.random().toString(36).slice(2, 8);
    sessionStorage.setItem(VISIT_KEY, sid);
    return { sid, first: true };
  } catch {
    return { sid: "", first: true };
  }
}

function send(body: Record<string, unknown>): void {
  if (refused()) return;
  // The page's name: its title up to the first " | " (the brand or the rest of a long search title), and "الصفحة
  // الرئيسية" for the home pages, whose title starts with the brand. Only " | " cuts it: a belt's title names its
  // colour after a dash ("… – أسود"), which an earlier version cut off, so the notices never said which belt it was.
  const home = location.pathname === "/" || location.pathname === "/ar/";
  const title = home ? "الصفحة الرئيسية" : (document.title.split(" | ")[0] ?? "").trim();
  const json = JSON.stringify({ ...body, path: location.pathname, title });
  try {
    if (navigator.sendBeacon?.(ACTIVITY_PATH, new Blob([json], { type: "text/plain" }))) return;
  } catch {
    /* fall through to fetch */
  }
  fetch(ACTIVITY_PATH, { method: "POST", body: json, keepalive: true }).catch(() => undefined);
}

export function initActivity(): void {
  if (document.documentElement.hasAttribute("data-owner-page")) return;
  if (isRobot(navigator.userAgent) || navigator.webdriver === true) return;
  const { sid, first } = visit();
  const last = new Map<string, number>();
  const act = (what: string): void => {
    const now = Date.now();
    if (now - (last.get(what) ?? 0) < 5000) return;
    last.set(what, now);
    send({ t: "act", what, sid });
  };
  // The visible words of a link or button: its label, else its first line of text.
  const words = (el: Element): string =>
    (el.getAttribute("aria-label") || el.getAttribute("title") || (el as HTMLElement).innerText?.split("\n").map((s) => s.trim()).find(Boolean) || el.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 70);

  document.addEventListener(
    "click",
    (event) => {
      const el = (event.target as Element | null)?.closest?.("a[href], button, summary, [role=button], label[for]");
      if (!el) return;
      // The cart's buttons are told by the cart itself, with the belt and the total (the TRACK_EVENT listener below).
      if (el.matches("[data-add], [data-checkout]")) return;
      if (el instanceof HTMLAnchorElement) {
        const href = el.getAttribute("href") ?? "";
        if (/^tel:/i.test(href)) return act(`ضغط على رقم التليفون ${href.slice(4)}`);
        if (/^mailto:/i.test(href)) return act(`ضغط على الإيميل ${href.slice(7).split("?")[0]}`);
        let url: URL;
        try {
          url = new URL(href, location.href);
        } catch {
          return;
        }
        if (/(^|\.)wa\.me$|whatsapp/i.test(url.hostname)) return act("ضغط على واتساب");
        if (url.origin !== location.origin) return act(`فتح لينك برّه الموقع: ${url.hostname}`);
        if (href.startsWith("#")) return act(`ضغط على: ${words(el) || href}`);
        // A link to another page of the site: the next page sends its own "opened" notice, so nothing here
        // (a colour on a belt's page changes in place and is told by the view_item step below).
        return;
      }
      const label = words(el);
      if (label) act(`ضغط على: ${label}`);
    },
    { capture: true, passive: true },
  );
  // Films play on their own while on screen (muted), so only a visitor's own play with sound counts.
  document.addEventListener("volumechange", (event) => {
    const v = event.target;
    if (v instanceof HTMLVideoElement && !v.muted) act("شغّل صوت فيديو");
  }, { capture: true, passive: true });
  // Cart steps, with the belt and the money: added to the cart, opened the order form, changed colour on a belt's page.
  const pounds = (piasters: number | undefined) => (piasters === undefined ? "" : ` (${Math.round(piasters / 100)} ج)`);
  let shownPath = location.pathname;
  document.addEventListener(TRACK_EVENT, (event) => {
    const e = (event as CustomEvent<TrackEvent>).detail;
    if (e.type === "add_to_cart") act(`🛒 حط في السلة: ${e.item.name ?? e.item.id}${pounds(e.item.price)}`);
    else if (e.type === "begin_checkout") {
      const count = e.items.reduce((n, i) => n + (i.quantity ?? 1), 0);
      const names = e.items.map((i) => `${i.name ?? i.id}${(i.quantity ?? 1) > 1 ? ` × ${i.quantity}` : ""}`).join("، ");
      act(`💳 فتح استمارة الطلب: ${count} ${count === 1 ? "حزام" : "أحزمة"} (${names})، الإجمالي ${Math.round(e.value / 100)} ج`);
    } else if (e.type === "view_item") {
      // A colour picked on a belt's page changes the address in place; the page's own view (same address) was told.
      if (location.pathname !== shownPath) act(`🎨 غيّر اللون: ${e.item.name ?? e.item.id}`);
      shownPath = location.pathname;
    }
  });
  document.addEventListener("copy", () => {
    const s = String(getSelection?.() ?? "").replace(/\s+/g, " ").trim();
    if (s) act(`نسخ نص: «${s.slice(0, 60)}${s.length > 60 ? "…" : ""}»`);
  }, { capture: true, passive: true });

  const view = (): void => send({ t: "view", first, sid, src: first ? sourceOf(location.search, document.referrer) : "" });
  const idle = (): void => {
    if ("requestIdleCallback" in window) requestIdleCallback(view, { timeout: 4000 });
    else setTimeout(view, 1500);
  };
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
}
