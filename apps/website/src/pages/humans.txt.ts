// /humans.txt (humanstxt.org; owner, 2026-11-16): who is behind the store, in the standard sections (TEAM, THANKS,
// SITE) that large sites use. Built from site.ts so the phone, email and social links match the rest of the site;
// "Last update" is the day of the build.
import { site } from "../site.ts";

export function GET(): Response {
  const phone = `+${site.whatsappInternational.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3 $4")}`;
  const body = `Vicuna is a women's waist belt brand based in Cairo, Egypt.
We design our belts, import our leathers, and built this store ourselves.

/* TEAM */
  Founder: Khaled Elaraby
  Role: Founder, designer and developer
  Contact: ${site.email}
  Phone and WhatsApp: ${phone}
${site.social.map((s) => `  ${s.label}: ${s.href}`).join("\n")}
  From: Cairo, Egypt

/* THANKS */
  Our customers, for every order, photo and kind word.

/* SITE */
  Last update: ${new Date().toISOString().slice(0, 10)}
  Language: English, Arabic
  Doctype: HTML5
  Standards: HTML5, CSS3, TypeScript, Schema.org
  Components: Astro
  Software: Cloudflare Workers, Cloudflare D1
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
