// Visit and action notices for the owner (lib/activity.ts, owner 2026-11-16). On every page: one notice when the
// page opens, then one for each tap on WhatsApp, phone or email, each link and button, each film played, and copied
// text. Sent with sendBeacon to the site Worker, which forwards a short message to the owner's Telegram.
// Rules this file keeps:
// - Nothing is sent after the visitor chose "Reject" in Cookie settings (checked before every notice).
// - Nothing runs while the page loads: the first notice waits for the page to finish loading and an idle moment.
// - The same action is not sent twice within 5 seconds.
import { ACTIVITY_PATH, sourceOf } from "../lib/activity.ts";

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
  const json = JSON.stringify({ ...body, path: location.pathname, title: document.title.split(/\s[|–—-]\s/)[0] ?? "" });
  try {
    if (navigator.sendBeacon?.(ACTIVITY_PATH, new Blob([json], { type: "text/plain" }))) return;
  } catch {
    /* fall through to fetch */
  }
  fetch(ACTIVITY_PATH, { method: "POST", body: json, keepalive: true }).catch(() => undefined);
}

export function initActivity(): void {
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
        return act(`ضغط على لينك: ${words(el) || url.pathname} ← ${url.pathname}`);
      }
      act(`ضغط على زرار: ${words(el) || "من غير اسم"}`);
    },
    { capture: true, passive: true },
  );
  // Films play on their own while on screen (muted), so only a visitor's own play with sound counts.
  document.addEventListener("volumechange", (event) => {
    const v = event.target;
    if (v instanceof HTMLVideoElement && !v.muted) act("شغّل صوت فيديو");
  }, { capture: true, passive: true });
  document.addEventListener("copy", () => {
    // Text copied from a form field (name, phone, address at checkout) is the visitor's own: never sent.
    const field = document.activeElement;
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || (field as HTMLElement | null)?.isContentEditable) return;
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
