// Photos in the journal guides' text: the srcset is built only from copies that exist, and every text photo is lazy.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { PROSE_SIZES, photoSrcset, proseImagesHtml, webpSize } from "../src/lib/prose-images.ts";

const pub = mkdtempSync(join(tmpdir(), "vicuna-public-"));
mkdirSync(join(pub, "img/looks"), { recursive: true });
for (const w of [400, 640, 800, 1200]) writeFileSync(join(pub, `img/looks/a-${w}.webp`), "");
writeFileSync(join(pub, "img/looks/alone-1200.webp"), "");

describe("text photos in the journal guides", () => {
  it("lists only the copies that exist, and nothing for other photos", () => {
    const cases: [string, string][] = [
      ["/img/looks/a-1200.webp", "/img/looks/a-400.webp 400w, /img/looks/a-640.webp 640w, /img/looks/a-800.webp 800w, /img/looks/a-1200.webp 1200w"],
      ["/img/looks/alone-1200.webp", ""],
      ["/img/looks/a-800.webp", ""],
      ["https://example.com/img/looks/a-1200.webp", ""],
      ["", ""],
    ];
    for (const [src, want] of cases) assert.equal(photoSrcset(src, pub), want, src);
  });

  it("makes every text photo lazy, adds a srcset when copies exist, and keeps what a photo already has", () => {
    const html = [
      '<p><img src="/img/looks/a-1200.webp" alt="x"></p>',
      '<p><img src="/img/looks/alone-1200.webp" alt="y" /></p>',
      '<p><img src="/img/looks/a-1200.webp" alt="z" loading="eager" srcset="/own.webp 1w"></p>',
    ].join("\n");
    const [a, b, c] = proseImagesHtml(html, pub).split("\n");
    assert.equal(a, `<p><img src="/img/looks/a-1200.webp" alt="x" srcset="${photoSrcset("/img/looks/a-1200.webp", pub)}" sizes="${PROSE_SIZES}" loading="lazy" decoding="async"></p>`);
    assert.equal(b, '<p><img src="/img/looks/alone-1200.webp" alt="y" loading="lazy" decoding="async"></p>');
    assert.equal(c, '<p><img src="/img/looks/a-1200.webp" alt="z" loading="eager" srcset="/own.webp 1w" decoding="async"></p>');
    assert.equal(proseImagesHtml("<p>no photos</p>", pub), "<p>no photos</p>");
  });
});

describe("text photos get their width and height", () => {
  // Smallest valid headers of the three WebP kinds, 1200 x 1500.
  const riff = (chunk: string, body: Buffer) => Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.from(chunk), Buffer.alloc(4), body]);
  const vp8x = Buffer.alloc(14); vp8x.writeUIntLE(1199, 4, 3); vp8x.writeUIntLE(1499, 7, 3);
  const vp8l = Buffer.alloc(14); vp8l[0] = 0x2f; vp8l.writeUInt32LE(1199 | (1499 << 14), 1);
  const vp8 = Buffer.alloc(14); vp8.writeUInt16LE(1200, 6); vp8.writeUInt16LE(1500, 8);
  const dir = mkdtempSync(join(tmpdir(), "vicuna-size-"));
  mkdirSync(join(dir, "img"), { recursive: true });
  writeFileSync(join(dir, "img/x.webp"), riff("VP8X", vp8x));
  writeFileSync(join(dir, "img/l.webp"), riff("VP8L", vp8l));
  writeFileSync(join(dir, "img/v.webp"), riff("VP8 ", vp8));
  writeFileSync(join(dir, "img/bad.webp"), "not a webp file at all, just text");

  it("reads the size of each kind of WebP, and nothing for other files", () => {
    for (const f of ["/img/x.webp", "/img/l.webp", "/img/v.webp"]) assert.deepEqual(webpSize(f, dir), { width: 1200, height: 1500 }, f);
    for (const f of ["/img/bad.webp", "/img/missing.webp", "/img/x.png", "https://example.com/img/x.webp"]) assert.equal(webpSize(f, dir), null, f);
  });

  it("adds width and height unless the photo has them", () => {
    assert.match(proseImagesHtml('<img src="/img/x.webp" alt="a">', dir), /width="1200" height="1500"/);
    const own = proseImagesHtml('<img src="/img/x.webp" alt="a" width="10" height="20">', dir);
    assert.ok(!own.includes('width="1200"'));
  });
});
