// Sold-out belts are hidden (ADR 0013): the pure rewrites and the site Worker around them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { catalog } from "@platform/commerce";
import { designPath, hasBeltCards, hideSoldOut, isSoldOut, productFromPath, productIdFromPath, sitemapWithoutSoldOut, skipSoldOutSiblings } from "../src/lib/availability.ts";
import { productGroupJsonLd, serializeJsonLd } from "@platform/seo";
import { productListOf } from "../src/lib/product-list.ts";
import worker from "../src/worker.ts";
import { REVIEWS_SLOT } from "../src/lib/reviews.ts";

const B = "/collections/vicuna-belts/";
const card = (id: string) => `<article class="card reveal" data-color="red" data-product="${id}" style="--i:0"><a href="${B}${id}/">x</a></article>`;
const swatch = (id: string, current = false) => `<a class="swatch" href="${B}${id}/" style="--c:#000"${current ? ' aria-current="true"' : ""} aria-label="x" title="x"></a>`;
const thinTie = catalog.products.filter((p) => p.style === "thin-tie").map((p) => p.id);

/** The parts of a built product page the Worker rewrites (same markup as ProductPage.astro). */
function productPage(id: string, prev: string, next: string, n: number, total: number): string {
  return [
    `<figure class="pdp-photo" style="--tint:#000" data-swipe-next="${B}${next}/" data-swipe-prev="${B}${prev}/">`,
    `<a class="pdp-arrow prev" href="${B}${prev}/" aria-label="اللون السابق: x"><svg></svg></a>`,
    `<a class="pdp-arrow next" href="${B}${next}/" aria-label="اللون التالي: x"><svg></svg></a>`,
    `<span class="pdp-count" dir="ltr">${n} / ${total}</span></figure>`,
    `<link rel="prefetch" href="${B}${next}/"><link rel="prefetch" href="${B}${prev}/">`,
  ].join("\n");
}

describe("hiding sold-out belts", () => {
  it("finds product pages in both languages and ignores other pages", () => {
    assert.equal(productIdFromPath(`${B}lace-white/`), "lace-white");
    assert.deepEqual(productFromPath(`/ar${B}ruffle-red/`)?.ar, true);
    assert.equal(productFromPath(`/en${B}ruffle-red/`), null, "old /en/ addresses are redirected, not pages");
    assert.equal(productIdFromPath(`${B}thin-tie/`), null, "a style page");
    assert.equal(productIdFromPath(B), null);
    assert.equal(productIdFromPath(`${B}not-a-product/`), null);
  });

  it("sold out only when the product is tracked at zero; untracked products stay", () => {
    assert.equal(isSoldOut({ "lace-white": 0 }, "lace-white"), true);
    assert.equal(isSoldOut({ "lace-white": 3 }, "lace-white"), false);
    assert.equal(isSoldOut({}, "lace-white"), false);
  });

  it("a sold-out product page sends the visitor to its design, in the same language", () => {
    const p = catalog.products.find((x) => x.id === "ruffle-red")!;
    assert.equal(designPath(p, false), `${B}ruffle/`);
    assert.equal(designPath(p, true), `/ar${B}ruffle/`);
  });

  it("removes the cards and colour swatches of sold-out belts, and nothing else", () => {
    const html = [card("ruffle-red"), card("ruffle-brown"), swatch("ruffle-red"), swatch("ruffle-brown")].join("\n");
    const out = hideSoldOut(html, ["ruffle-red"]);
    assert.doesNotMatch(out, /data-product="ruffle-red"/);
    assert.doesNotMatch(out, /href="\/collections\/vicuna-belts\/ruffle-red\/"/);
    assert.match(out, /data-product="ruffle-brown"/);
    assert.match(out, /href="\/collections\/vicuna-belts\/ruffle-brown\/"/);
    assert.equal(hideSoldOut(html, []), html);
  });

  it("knows the pages with belt cards: belts, home and guides, in both languages", () => {
    for (const p of ["/", "/ar/", B, `/ar${B}wide-tie/`, `${B}ruffle-red/`, "/journal/style-guides/corset-belt/", "/ar/journal/style-guides/corset-belt/"]) assert.ok(hasBeltCards(p), p);
    for (const p of ["/about/", "/ar/about/", "/journal/style-guides/", "/journal/", "/favorites/", "/collections/", "/robots.txt"]) assert.ok(!hasBeltCards(p), p);
  });

  it("the listing says how many belts are left, in both languages", () => {
    const list = (count: string) => `<p class="collection-count">${count}</p><div class="card-grid">${card("ruffle-red")}${card("ruffle-brown")}${card("lace-white")}</div>`;
    assert.match(hideSoldOut(list("Showing 3 products"), ["ruffle-red"]), /<p class="collection-count">Showing 2 products<\/p>/);
    assert.match(hideSoldOut(list("3 منتج"), ["ruffle-red", "lace-white"]), /<p class="collection-count">1 منتج<\/p>/);
    assert.match(hideSoldOut(list("Showing 3 products"), ["thin-tie-red"]), /Showing 3 products/);
  });

  it("a guide whose belts are all sold out loses that part, and keeps its other parts", () => {
    const more = '<section class="wrap style-group"><div class="group-head"><h2>Read next</h2></div><ul class="more-list"><li>x</li></ul></section>';
    const guide = `<section class="wrap style-group"><div class="group-head"><h2>Belts in this guide</h2></div><div class="grid">${card("ruffle-red")}${card("ruffle-brown")}</div></section>${more}`;
    assert.equal(hideSoldOut(guide, ["ruffle-red", "ruffle-brown"]), more);
    assert.match(hideSoldOut(guide, ["ruffle-red"]), /Belts in this guide.*ruffle-brown/);
  });

  it("takes sold-out belts out of the page's product list (structured data) and numbers the rest again", () => {
    const list = productListOf("ar", catalog.products.filter((p) => p.style === "ruffle"));
    const html = `<head><script type="application/ld+json">{"@type":"BreadcrumbList"}</script><script type="application/ld+json" data-product-list>${list}</script></head>`;
    const out = hideSoldOut(html, ["ruffle-red"]);
    const body = /data-product-list>([\s\S]*?)<\/script>/.exec(out)![1]!;
    const els = (JSON.parse(body) as { itemListElement: Array<{ position: number; item: { url: string } }> }).itemListElement;
    assert.deepEqual(els.map((e) => e.item.url), [`https://vicuna-eg.com/ar${B}ruffle-brown/`]);
    assert.deepEqual(els.map((e) => e.position), [1]);
    assert.match(out, /\{"@type":"BreadcrumbList"\}/, "other structured data is untouched");
    assert.equal(hideSoldOut(html, []), html);
    const broken = '<script type="application/ld+json" data-product-list>{not json</script>';
    assert.equal(hideSoldOut(broken, ["ruffle-red"]), broken, "a list it cannot read is left as it is");
  });

  it("takes sold-out colours out of a product page's design (the ProductGroup's other variants), keeping the page's own colour", () => {
    const group = productGroupJsonLd({
      name: "Ruffle waist belt",
      description: "d",
      groupId: "ruffle",
      brand: "Vicuna",
      variesBy: ["color"],
      variant: { name: "Ruffle Brown", description: "d", url: `https://vicuna-eg.com${B}ruffle-brown/`, images: [], sku: "ruffle-brown", brand: "Vicuna", price: 200, currency: "EGP", inStock: true },
      otherVariantUrls: [`https://vicuna-eg.com${B}ruffle-red/`],
    });
    const html = `<script type="application/ld+json">${serializeJsonLd([group, { "@type": "BreadcrumbList" }])}</script>`;
    const out = hideSoldOut(html, ["ruffle-red"]);
    const [data] = JSON.parse(/>(\[[\s\S]*\])</.exec(out)![1]!) as Array<{ hasVariant: Array<Record<string, unknown>> }>;
    assert.equal(data!.hasVariant.length, 1);
    assert.equal(data!.hasVariant[0]!["sku"], "ruffle-brown");
    assert.equal(hideSoldOut(html, []), html);
    assert.equal(hideSoldOut(html, ["ruffle-brown"]).includes('"sku":"ruffle-brown"'), true, "the page's own colour is never removed (a sold-out page redirects instead)");
  });

  it("product photo arrows skip sold-out colours; with no other colour left, arrows and counter go", () => {
    const [a, b, c] = thinTie as [string, string, string];
    const html = productPage(a, thinTie.at(-1)!, b, 1, thinTie.length);
    const out = skipSoldOutSiblings(html, catalog.products.find((p) => p.id === a)!, false, [b]);
    assert.match(out, new RegExp(`class="pdp-arrow next" href="${B}${c}/"`));
    assert.match(out, new RegExp(`data-swipe-next="${B}${c}/"`));
    assert.match(out, new RegExp(`>1 / ${thinTie.length - 1}<`));
    assert.doesNotMatch(out, /rel="prefetch"/);
    const alone = skipSoldOutSiblings(html, catalog.products.find((p) => p.id === a)!, false, thinTie.filter((id) => id !== a));
    assert.doesNotMatch(alone, /pdp-arrow|pdp-count|data-swipe-/);
  });

  it("removes sold-out product pages (both languages) from the sitemap", () => {
    const xml = ["ruffle-red", "ruffle-brown"].flatMap((id) => [`<url><loc>https://vicuna-eg.com${B}${id}/</loc></url>`, `<url><loc>https://vicuna-eg.com/ar${B}${id}/</loc></url>`]).join("\n");
    const out = sitemapWithoutSoldOut(xml, ["ruffle-red"]);
    assert.doesNotMatch(out, /ruffle-red/);
    assert.equal((out.match(/ruffle-brown/g) ?? []).length, 2);
  });

  it("removes a sold-out page's whole line, photos included, from the real sitemap", async () => {
    const { buildSitemapXml } = await import("@platform/seo");
    const img = (id: string) => [`https://vicuna-eg.com/img/products/${id}.webp`, `https://vicuna-eg.com/img/looks/${id}-1200.webp`];
    const xml = buildSitemapXml(["ruffle-red", "ruffle-brown"].flatMap((id) => [
      { loc: `https://vicuna-eg.com${B}${id}/`, images: img(id) },
      { loc: `https://vicuna-eg.com/ar${B}${id}/`, images: img(id) },
    ]));
    const out = sitemapWithoutSoldOut(xml, ["ruffle-red"]);
    assert.doesNotMatch(out, /ruffle-red/);
    assert.equal((out.match(/<url>/g) ?? []).length, 2);
    assert.match(out, /<\/urlset>\n$/);
    for (const line of out.split("\n").filter((l) => l.includes("<url>"))) assert.match(line, /^  <url>.*<\/url>$/);
  });

  it("the components still have the markup the rewrites look for", () => {
    const read = (f: string) => readFileSync(new URL(`../src/components/${f}`, import.meta.url), "utf8");
    assert.match(read("ProductCard.astro"), /<article class="card reveal" data-color=\{product\.color\} data-product=\{product\.id\}/);
    const page = read("ProductPage.astro");
    assert.match(page, /<a class="swatch big" href=\{beltsUrl\(lang, sib\.id\)\}/);
    // The home page's on-model photos are cards too, so a sold-out belt's photos leave the home page as well.
    assert.match(read("Home.astro"), /<article class="card look-card" data-product=\{s\.p\.id\}>/);
    // The listing's count and the guide's belts part.
    assert.match(read("Collection.astro"), /<p class="collection-count">\{ar \? `\$\{list\.length\} منتج` : `Showing \$\{list\.length\} products`\}<\/p>/);
    const guide = readFileSync(new URL("../src/pages/journal/style-guides/[slug].astro", import.meta.url), "utf8");
    assert.match(guide, /<section class="wrap style-group">\s*<div class="group-head"><h2>\{t\.products\}<\/h2><\/div>\s*<div class="grid">/);
    const look = '<article class="card look-card" data-product="lace-white">\n<a href="/collections/vicuna-belts/lace-white/"><img src="x" alt=""></a>\n</article>';
    assert.equal(hideSoldOut(`<div>${look}${look}</div>`, ["lace-white"]), "<div></div>");
    for (const re of [/<a class="pdp-arrow prev" href=/, /<a class="pdp-arrow next" href=/, /<span class="pdp-count"/, /data-swipe-next=/, /<link rel="prefetch"/]) assert.match(page, re);
  });
});

describe("site Worker", () => {
  const assets = (body: string, type = "text/html; charset=utf-8") => ({
    fetch: async (req: Request) => {
      assert.equal(req.headers.get("If-None-Match"), null, "conditional headers are removed");
      return new Response(body, { headers: { "Content-Type": type, ETag: '"abc"' } });
    },
  });
  const noReviews = { count: 0, average: 0, reviews: [] };
  const api = (stock: Record<string, number> | "down", reviews: unknown = noReviews, asked: string[] = []) => ({
    fetch: async (req: Request) => {
      const url = new URL(req.url);
      asked.push(url.pathname + url.search);
      if (stock === "down") throw new Error("unreachable");
      if (url.pathname === "/api/reviews") return Response.json(reviews);
      assert.equal(url.pathname, "/api/stock");
      return Response.json({ stock });
    },
  });
  const get = (path: string) => new Request(`https://staging.vicuna-eg.com${path}`, { headers: { "If-None-Match": '"abc"' } });

  it("a sold-out product page redirects to its design", async () => {
    const res = await worker.fetch(get(`${B}ruffle-red/`), { ASSETS: assets("page"), API: api({ "ruffle-red": 0 }) });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("Location"), `${B}ruffle/`);
  });

  it("the Arabic pages under /ar/ get the same treatment: redirect to the Arabic design page, and cards removed", async () => {
    const res = await worker.fetch(get(`/ar${B}ruffle-red/`), { ASSETS: assets("page"), API: api({ "ruffle-red": 0 }) });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("Location"), `/ar${B}ruffle/`);
    const list = await worker.fetch(get(`/ar${B}`), { ASSETS: assets(card("ruffle-red") + card("ruffle-brown")), API: api({ "ruffle-red": 0 }) });
    const html = await list.text();
    assert.doesNotMatch(html, /ruffle-red/);
    assert.match(html, /ruffle-brown/);
  });

  it("old /en/ addresses move to the same page at the root for good (English only since 2026-10-19)", async () => {
    for (const [from, to] of [[`/en${B}ruffle-red/`, `${B}ruffle-red/`], ["/en/", "/"], ["/en", "/"], ["/en/privacy/?x=1", "/privacy/?x=1"]] as const) {
      const res = await worker.fetch(get(from), { ASSETS: assets("page"), API: api({}) });
      assert.equal(res.status, 301, from);
      assert.equal(res.headers.get("Location"), to);
    }
    for (const from of ["/collections", "/collections/", "/collections/all/"]) {
      const res = await worker.fetch(get(from), { ASSETS: assets("page"), API: api({}) });
      assert.equal(res.status, 301, from);
      assert.equal(res.headers.get("Location"), B);
    }
    const plain = await worker.fetch(new Request("https://staging.vicuna-eg.com/english/"), { ASSETS: { fetch: async () => new Response("page") }, API: api({}) });
    assert.equal(plain.status, 200, "only /en and /en/... move");
  });

  it("the assets' 307 that adds the trailing slash leaves as a permanent 301; other redirects pass unchanged", async () => {
    const redirect = (status: number, location: string) => ({ fetch: async () => new Response(null, { status, headers: { Location: location } }) });
    for (const [from, to] of [["/ar", "/ar/"], ["/about", "/about/"], [`${B}lace`, `${B}lace/`], ["/journal/style-guides/x/index.html", "/journal/style-guides/x/"]] as const) {
      const res = await worker.fetch(get(from), { ASSETS: redirect(307, to), API: api({}) });
      assert.equal(res.status, 301, from);
      assert.equal(res.headers.get("Location"), to);
    }
    const absolute = await worker.fetch(get("/faq"), { ASSETS: redirect(307, "https://staging.vicuna-eg.com/faq/"), API: api({}) });
    assert.equal(absolute.status, 301, "an absolute Location on the same host counts too");
    const elsewhere = await worker.fetch(get("/about"), { ASSETS: redirect(307, "/contact/"), API: api({}) });
    assert.equal(elsewhere.status, 307, "a move to another page is not touched");
    const otherHost = await worker.fetch(get("/about"), { ASSETS: redirect(307, "https://example.com/about/"), API: api({}) });
    assert.equal(otherHost.status, 307, "a move to another host is not touched");
    const temporary = await worker.fetch(get("/about"), { ASSETS: redirect(302, "/about/"), API: api({}) });
    assert.equal(temporary.status, 302, "only the assets' 307 is changed");
  });

  it("an in-stock product page is served, without ETag and with no-cache", async () => {
    const res = await worker.fetch(get(`${B}ruffle-brown/`), { ASSETS: assets(card("ruffle-brown")), API: api({ "ruffle-brown": 5 }) });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /ruffle-brown/);
    assert.equal(res.headers.get("ETag"), null);
    assert.equal(res.headers.get("Cache-Control"), "no-cache, no-transform");
  });

  it("the belts page loses the sold-out cards", async () => {
    const res = await worker.fetch(get(B), { ASSETS: assets(card("ruffle-red") + card("ruffle-brown")), API: api({ "ruffle-red": 0 }) });
    const html = await res.text();
    assert.doesNotMatch(html, /ruffle-red/);
    assert.match(html, /ruffle-brown/);
  });

  it("the home pages and the guides lose the sold-out cards too", async () => {
    for (const path of ["/", "/ar/", "/journal/style-guides/corset-belt/"]) {
      const asked: string[] = [];
      const res = await worker.fetch(get(path), { ASSETS: assets(card("ruffle-red") + card("ruffle-brown")), API: api({ "ruffle-red": 0 }, noReviews, asked) });
      const html = await res.text();
      assert.doesNotMatch(html, /ruffle-red/, path);
      assert.match(html, /ruffle-brown/, path);
      assert.deepEqual(asked, ["/api/stock"], path);
    }
  });

  it("a belt's page gets its approved reviews written in; other pages never ask for them", async () => {
    const asked: string[] = [];
    const one = { count: 1, average: 5, reviews: [{ name: "Mona", rating: 5, body: "Lovely belt, soft and well made", date: "2026-12-06" }] };
    const res = await worker.fetch(get(`${B}ruffle-red/`), { ASSETS: assets(`<main>ruffle-red</main>${REVIEWS_SLOT}`), API: api({}, one, asked) });
    const html = await res.text();
    assert.ok(asked.includes("/api/reviews?product=ruffle-red"));
    assert.match(html, /Customer reviews/);
    assert.ok(!html.includes(REVIEWS_SLOT));
    const none = await worker.fetch(get(`${B}ruffle-red/`), { ASSETS: assets(`<main>ruffle-red</main>${REVIEWS_SLOT}`), API: api({}) });
    assert.ok((await none.text()).includes(REVIEWS_SLOT), "no approved review: the page is left as built");
    const designAsked: string[] = [];
    await worker.fetch(get(`${B}ruffle/`), { ASSETS: assets(card("ruffle-red")), API: api({}, one, designAsked) });
    assert.deepEqual(designAsked, ["/api/stock"]);
  });

  it("API down: pages are served as built", async () => {
    const res = await worker.fetch(get(`${B}ruffle-red/`), { ASSETS: assets(card("ruffle-red")), API: api("down") });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /ruffle-red/);
  });

  it("a missing versioned file is never stored; a found one keeps its year", async () => {
    const answer = (status: number) => ({ fetch: async () => new Response("x", { status, headers: { "Cache-Control": "public, max-age=31536000, immutable" } }) });
    const missing = await worker.fetch(new Request("https://vicuna-eg.com/v/abc/img/looks/x.webp"), { ASSETS: answer(404) });
    assert.equal(missing.headers.get("Cache-Control"), "no-store");
    const found = await worker.fetch(new Request("https://vicuna-eg.com/v/abc/img/looks/x.webp"), { ASSETS: answer(200) });
    assert.equal(found.headers.get("Cache-Control"), "public, max-age=31536000, immutable");
  });

  it("other paths go straight to the assets, without a stock lookup", async () => {
    let seen = "";
    const res = await worker.fetch(new Request("https://staging.vicuna-eg.com/about/"), {
      ASSETS: { fetch: async (req: Request) => ((seen = new URL(req.url).pathname), new Response("about")) },
      API: { fetch: async () => assert.fail("no stock lookup for other pages") },
    });
    assert.equal(seen, "/about/");
    assert.equal(await res.text(), "about");
  });

  it("pages leave compressed and marked no-transform; other files are untouched", async () => {
    const html = (ae: string) => worker.fetch(new Request("https://staging.vicuna-eg.com/about/", { headers: { "Accept-Encoding": ae } }), {
      ASSETS: { fetch: async () => new Response("<p>about</p>", { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" } }) },
    });
    const br = await html("gzip, deflate, br, zstd");
    assert.equal(br.headers.get("Cache-Control"), "public, max-age=0, must-revalidate, no-transform");
    assert.equal(br.headers.get("Content-Encoding"), "br");
    assert.match(br.headers.get("Vary") ?? "", /Accept-Encoding/);
    assert.equal((await html("gzip")).headers.get("Content-Encoding"), "gzip");
    assert.equal((await html("identity")).headers.get("Content-Encoding"), null);
    const css = await worker.fetch(new Request("https://staging.vicuna-eg.com/favicon-48.png"), {
      ASSETS: { fetch: async () => new Response("png", { headers: { "Content-Type": "image/png" } }) },
    });
    assert.equal(css.headers.get("Cache-Control"), null);
    assert.equal(css.headers.get("Content-Encoding"), null);
  });
});
