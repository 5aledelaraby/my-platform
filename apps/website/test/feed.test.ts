// The catalog feed for Meta and Google Merchant Center: same columns as the old site, catalogue ids and prices,
// and sold-out rows marked by the site Worker.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { catalog, lookupProduct } from "@platform/commerce";
import { AR_FEED_HEADER, AR_FEED_PATH, FEED_HEADER, FEED_LOOKS, FEED_PATH, LOCAL_FEED_HEADER, LOCAL_FEED_PATH, NOT_IN_FEED, STORE_CODE, buildFeedCsv, buildLocalInventoryCsv, feedWithStock } from "../src/lib/feed.ts";
import worker from "../src/worker.ts";
import { GTINS } from "../src/lib/identifiers.ts";
import { detailsOf, highlightsOf } from "../src/lib/highlights.ts";
import { hasAiMark } from "../src/lib/ai-photo.ts";

const csv = buildFeedCsv({
  siteUrl: "https://vicuna-eg.com",
  brand: "Vicuna",
  productUrl: (p) => `https://vicuna-eg.com/collections/vicuna-belts/${p.id}/`,
});
const arCsv = buildFeedCsv({
  siteUrl: "https://vicuna-eg.com",
  brand: "Vicuna",
  productUrl: (p) => `https://vicuna-eg.com/ar/collections/vicuna-belts/${p.id}/`,
  lang: "ar",
});
const parse = (line: string) => line.slice(1, -1).split('","');
const rows = csv.trim().split("\n").slice(1).map(parse);
const col = (name: (typeof FEED_HEADER)[number]) => FEED_HEADER.indexOf(name);

describe("catalog feed", () => {
  it("keeps the old feed's columns plus Google's highlights and details, one row per product, ids = catalogue ids (= Pixel content_ids)", () => {
    assert.equal(csv.split("\n")[0], FEED_HEADER.join(","));
    assert.equal(FEED_HEADER.length, 24);
    assert.deepEqual(FEED_HEADER.slice(-3), ["product_highlight", "product_detail", "lifestyle_image_link"]);
    assert.deepEqual(rows.map((r) => r[0]), catalog.products.filter((p) => !NOT_IN_FEED.has(p.style)).map((p) => p.id));
    for (const r of rows) assert.equal(r.length, FEED_HEADER.length, r[0]);
  });

  it("gives every belt Vicuna's model number (MPN) and a GTIN only from a real barcode", () => {
    for (const r of rows) {
      assert.equal(r[col("identifier_exists")], "yes", r[0]);
      assert.equal(r[col("mpn")], `VCN-${r[0]!.toUpperCase()}`, r[0]);
      assert.equal(r[col("gtin")], GTINS[r[0]!] ?? "", r[0]);
    }
  });

  it("uses the real prices (croc and snake at their own price) and in stock by default", () => {
    for (const r of rows) {
      const p = lookupProduct(r[0]!);
      assert.equal(r[col("price")], `${(p!.unitPrice / 100).toFixed(2)} EGP`);
      assert.equal(r[col("availability")], "in stock");
    }
    assert.equal(rows.find((r) => r[0] === "thin-tie-croc-wine")?.[col("price")], "200.00 EGP");
    assert.equal(rows.find((r) => r[0] === "thin-tie-red")?.[col("price")], "120.00 EGP");
  });

  it("titles name the design and colour, and every image the feed points to exists", () => {
    // English since 2026-10-19 (the site is English only).
    assert.equal(rows.find((r) => r[0] === "thin-tie-croc-wine")?.[col("title")], "Thin Tie Croc Wine Waist Belt");
    assert.equal(rows.find((r) => r[0] === "lace-white")?.[col("title")], "Lace White Waist Belt");
    for (const r of rows) {
      for (const link of [r[col("image_link")], r[col("additional_image_link")], r[col("lifestyle_image_link")]]) {
        if (!link) continue;
        const file = new URL(`../public${new URL(link).pathname}`, import.meta.url);
        assert.ok(existsSync(file), `missing ${link}`);
      }
    }
  });

  it("gives every belt 4 to 10 highlights and its measured details, in Google's text format, with only facts the pages state", () => {
    for (const lang of ["en", "ar"] as const) {
      for (const p of catalog.products) {
        const hs = highlightsOf(lang, p);
        assert.ok(hs.length >= 4 && hs.length <= 10, `${lang} ${p.id}: ${hs.length} highlights`);
        assert.equal(new Set(hs).size, hs.length, `${lang} ${p.id}: no repeats`);
        for (const h of hs) {
          assert.ok(h.length >= 1 && h.length <= 150, `${lang} ${p.id}: "${h}" is 1 to 150 characters`);
          assert.ok(!h.includes(","), `${lang} ${p.id}: "${h}" has no comma (a comma separates two highlights)`);
          assert.ok(!h.includes("جلد طبيعي") && !/genuine|natural leather/i.test(h), `${lang} ${p.id}: regular belts are vegan leather`);
          assert.equal(/[\u0600-\u06FF]/.test(h), lang === "ar", `${lang} ${p.id}: "${h}" is in the feed's language`);
        }
        for (const d of detailsOf(lang, p)) {
          assert.equal(d.split(":").length, 3, `${lang} ${p.id}: "${d}" is section:name:value`);
          assert.ok(!d.includes(","), `${lang} ${p.id}: "${d}" has no comma`);
        }
      }
    }
    const wide = rows.find((r) => r[0] === "wide-tie-black")!;
    assert.equal(wide[col("product_detail")], "Dimensions:Width:14 cm,Dimensions:Length:140 cm,General:Fastening:Tie,General:Craft:Laser-cut and sewn by hand");
    assert.ok(wide[col("product_highlight")]!.split(",").includes("14 cm wide and 140 cm long"));
    const croc = rows.find((r) => r[0] === "thin-tie-croc-wine")![col("product_highlight")]!.split(",");
    assert.ok(croc.includes("Croc print with a raised texture"));
    assert.ok(!rows.find((r) => r[0] === "thin-tie-red")![col("product_highlight")]!.includes("Croc"), "plain belts are not called croc");
  });

  it("sends the on-model photo only for the belts picked, marked as AI-made in the file, as Google requires", () => {
    for (const r of rows) {
      const want = FEED_LOOKS.has(r[0]!) ? `https://vicuna-eg.com/catalog/img/looks/${r[0]}.jpg` : "";
      assert.equal(r[col("additional_image_link")], want, r[0]);
      assert.equal(r[col("lifestyle_image_link")], want, r[0]);
      if (want) assert.ok(hasAiMark(new Uint8Array(readFileSync(new URL(`../public/catalog/img/looks/${r[0]}.jpg`, import.meta.url)))), `${r[0]}: AI mark`);
    }
    assert.equal(FEED_LOOKS.has("lace-white") || FEED_LOOKS.has("ruffle-brown"), false, "their photos show a different belt");
    for (const id of FEED_LOOKS) assert.ok(rows.some((r) => r[0] === id), `${id} is in the feed`);
  });

  it("leaves the site-only designs out of the ad catalogue", () => {
    assert.ok(catalog.products.some((p) => p.style === "pattern"), "the pattern belts are in the store");
    assert.equal(rows.some((r) => lookupProduct(r[0]!)?.style === "pattern"), false);
  });

  it("drops only the sold-out rows", () => {
    const out = feedWithStock(csv, (id) => id === "lace-white");
    const after = out.trim().split("\n").slice(1).map(parse);
    assert.equal(after.length, rows.length - 1);
    assert.equal(after.some((r) => r[0] === "lace-white"), false);
    assert.equal(out.split("\n")[0], FEED_HEADER.join(","), "header kept");
    assert.equal(feedWithStock(out, (id) => id === "lace-white"), out, "idempotent");
  });

  it("the site Worker serves the feed with live stock", async () => {
    const res = await worker.fetch(new Request(`https://vicuna-eg.com${FEED_PATH}`), {
      ASSETS: { fetch: async () => new Response(csv, { headers: { "Content-Type": "text/csv", ETag: '"x"' } }) },
      API: { fetch: async () => Response.json({ stock: { "lace-white": 0, "ruffle-red": 4 } }) },
    });
    const after = (await res.text()).trim().split("\n").slice(1).map(parse);
    assert.equal(after.some((r) => r[0] === "lace-white"), false);
    assert.equal(after.find((r) => r[0] === "ruffle-red")?.[col("availability")], "in stock");
    assert.equal(res.headers.get("ETag"), null);
  });

  it("local inventory: the same belts and prices, for pickup at the store, sold-out rows dropped by the Worker", async () => {
    const local = buildLocalInventoryCsv();
    const lrows = local.trim().split("\n").slice(1).map(parse);
    assert.equal(local.split("\n")[0], LOCAL_FEED_HEADER.join(","));
    assert.deepEqual(lrows.map((r) => r[0]), rows.map((r) => r[0]));
    for (const r of lrows) {
      assert.equal(r[1], STORE_CODE);
      assert.equal(r[2], "in_stock");
      assert.equal(r[3], rows.find((m) => m[0] === r[0])?.[col("price")]);
      assert.equal(r[4], "reserve");
    }
    const res = await worker.fetch(new Request(`https://vicuna-eg.com${LOCAL_FEED_PATH}`), {
      ASSETS: { fetch: async () => new Response(local, { headers: { "Content-Type": "text/csv" } }) },
      API: { fetch: async () => Response.json({ stock: { "lace-white": 0 } }) },
    });
    assert.equal((await res.text()).includes('"lace-white"'), false);
  });

  describe("Arabic copy for Google Merchant Center", () => {
    const arRows = arCsv.trim().split("\n").slice(1).map(parse);
    const fixed = ["id", "availability", "condition", "price", "image_link", "brand", "google_product_category", "fb_product_category", "item_group_id", "gender", "age_group", "identifier_exists", "mpn", "gtin"] as const;

    const arCol = (name: (typeof AR_FEED_HEADER)[number]) => AR_FEED_HEADER.indexOf(name);

    it("has the English feed's columns without Meta's, and the same ids, prices, photos and fixed values", () => {
      assert.equal(arCsv.split("\n")[0], AR_FEED_HEADER.join(","));
      assert.deepEqual(AR_FEED_HEADER, FEED_HEADER.filter((c) => c !== "fb_product_category"));
      assert.equal(arRows.length, rows.length);
      arRows.forEach((r, i) => {
        assert.equal(r.length, AR_FEED_HEADER.length, r[0]);
        for (const name of fixed) if (name !== "fb_product_category") assert.equal(r[arCol(name)], rows[i]![col(name)], `${r[0]} ${name}`);
      });
    });

    it("writes the title, description, colour, type and material in Arabic, as the brand rules say", () => {
      assert.equal(arRows.find((r) => r[0] === "thin-tie-red")?.[arCol("title")], "حزام خصر رباط رفيع أحمر من جلد");
      assert.equal(arRows.find((r) => r[0] === "lace-white")?.[arCol("title")], "حزام خصر دانتيل أبيض من جلد");
      for (const r of arRows) {
        for (const name of ["title", "description", "color", "product_type", "material"] as const) {
          assert.match(r[arCol(name)]!, /[\u0600-\u06FF]/, `${r[0]} ${name} is Arabic`);
        }
        assert.ok(r[arCol("title")]!.startsWith("حزام خصر "), r[0]);
        assert.ok(r[arCol("product_type")]!.startsWith("إكسسوارات حريمي > أحزمة الخصر > "), r[0]);
        assert.ok(!r.join(" ").includes("جلد طبيعي"), `${r[0]}: regular belts are vegan leather`);
      }
    });

    it("links every row to its Arabic product page", () => {
      for (const r of arRows) assert.equal(r[arCol("link")], `https://vicuna-eg.com/ar/collections/vicuna-belts/${r[0]}/`);
    });

    it("the site Worker serves it with live stock too", async () => {
      const res = await worker.fetch(new Request(`https://vicuna-eg.com${AR_FEED_PATH}`), {
        ASSETS: { fetch: async () => new Response(arCsv, { headers: { "Content-Type": "text/csv" } }) },
        API: { fetch: async () => Response.json({ stock: { "lace-white": 0 } }) },
      });
      const after = (await res.text()).trim().split("\n").slice(1).map(parse);
      assert.equal(after.length, arRows.length - 1);
      assert.equal(after.some((r) => r[0] === "lace-white"), false);
    });
  });
});
