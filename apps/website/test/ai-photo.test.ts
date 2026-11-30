// The on-model photos are AI-made (owner, 2026-12-01) and must say so in the file (ADR 0021, Google Merchant Center).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { AI_SOURCE, hasAiMark, markJpeg, markWebp } from "../src/lib/ai-photo.ts";

const looks = new URL("../public/img/looks/", import.meta.url);

describe("AI-made photos", () => {
  it("every on-model photo on the site says it is AI-made (run scripts/mark-ai-photos.ts on a new one)", () => {
    const files = readdirSync(looks).filter((f) => f.endsWith(".webp"));
    assert.ok(files.length > 0);
    for (const f of files) assert.ok(hasAiMark(new Uint8Array(readFileSync(new URL(f, looks)))), `${f} has no AI mark`);
  });

  it("marks a simple WebP as an extended one with the XMP flag and the picture's size, once", () => {
    const bytes = new Uint8Array(readFileSync(new URL("../public/img/products/lace-white-480.webp", import.meta.url)));
    assert.equal(hasAiMark(bytes), false, "real product photos carry no AI mark");
    const out = markWebp(bytes);
    const t = (from: number, to: number) => String.fromCharCode(...out.subarray(from, to));
    assert.equal(t(0, 4), "RIFF");
    assert.equal(new DataView(out.buffer, out.byteOffset).getUint32(4, true), out.length - 8, "RIFF size");
    assert.equal(t(12, 16), "VP8X");
    assert.equal(out[20]! & 0x04, 0x04, "XMP flag");
    assert.ok(hasAiMark(out));
    assert.equal(markWebp(out), out, "a marked file is left as it is");
  });

  it("marks a JPEG with an XMP segment right after the start marker", () => {
    const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xdb, 0x00, 0x02, 0xff, 0xd9);
    const out = markJpeg(jpeg);
    assert.deepEqual([...out.subarray(0, 4)], [0xff, 0xd8, 0xff, 0xe1]);
    assert.ok(new TextDecoder().decode(out).includes(AI_SOURCE));
    assert.deepEqual([...out.subarray(-6)], [0xff, 0xdb, 0x00, 0x02, 0xff, 0xd9], "the picture data is unchanged");
  });
});
