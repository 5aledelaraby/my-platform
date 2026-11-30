// The on-model photos are made with AI (owner, 2026-12-01). Google requires AI-made images sent to Merchant Center to
// say so in the file (IPTC "digital source type" = trainedAlgorithmicMedia, in the image's XMP), so every on-model
// photo carries that line (ADR 0021). It changes nothing visible. The real product photos (the belt alone) do not.
// These functions add it to a WebP or JPEG file without re-encoding the picture; scripts/mark-ai-photos.ts runs them.

export const AI_SOURCE = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";

export const AI_XMP =
  '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>' +
  '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
  '<rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/">' +
  `<Iptc4xmpExt:DigitalSourceType>${AI_SOURCE}</Iptc4xmpExt:DigitalSourceType>` +
  '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const text = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
const u32le = (n: number) => Uint8Array.of(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255);
const u24le = (n: number) => Uint8Array.of(n & 255, (n >> 8) & 255, (n >> 16) & 255);
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** True when the file already says it was made with AI. */
export function hasAiMark(bytes: Uint8Array): boolean {
  return new TextDecoder("latin1").decode(bytes).includes(AI_SOURCE);
}

/**
 * Adds the AI line to a WebP file as an XMP chunk. A simple lossy WebP ("VP8 ") becomes the extended format: a VP8X
 * header with the XMP flag and the picture's size, the same picture data, then the XMP chunk.
 */
export function markWebp(bytes: Uint8Array): Uint8Array {
  if (hasAiMark(bytes)) return bytes;
  if (text(bytes, 0, 4) !== "RIFF" || text(bytes, 8, 12) !== "WEBP") throw new Error("not a WebP file");
  const first = text(bytes, 12, 16);
  const body = bytes.subarray(12);
  const xmp = new TextEncoder().encode(AI_XMP);
  const xmpChunk = concat(ascii("XMP "), u32le(xmp.length), xmp, xmp.length % 2 ? Uint8Array.of(0) : new Uint8Array(0));
  let chunks: Uint8Array;
  if (first === "VP8X") {
    chunks = new Uint8Array(body);
    chunks[8] = chunks[8]! | 0x04; // the XMP flag
  } else if (first === "VP8 ") {
    // The frame header: 3 bytes of frame tag, the start code 9d 01 2a, then 14-bit width and height.
    const f = 20;
    if (bytes[f + 3] !== 0x9d || bytes[f + 4] !== 0x01 || bytes[f + 5] !== 0x2a) throw new Error("unexpected VP8 frame");
    const width = (bytes[f + 6]! | (bytes[f + 7]! << 8)) & 0x3fff;
    const height = (bytes[f + 8]! | (bytes[f + 9]! << 8)) & 0x3fff;
    const vp8x = concat(ascii("VP8X"), u32le(10), Uint8Array.of(0x04, 0, 0, 0), u24le(width - 1), u24le(height - 1));
    chunks = concat(vp8x, body);
  } else {
    throw new Error(`unsupported WebP kind "${first}"`);
  }
  const payload = concat(ascii("WEBP"), chunks, xmpChunk);
  return concat(ascii("RIFF"), u32le(payload.length), payload);
}

/** Adds the AI line to a JPEG file as an XMP segment (APP1) right after the start marker. */
export function markJpeg(bytes: Uint8Array): Uint8Array {
  if (hasAiMark(bytes)) return bytes;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("not a JPEG file");
  const data = concat(ascii("http://ns.adobe.com/xap/1.0/\0"), new TextEncoder().encode(AI_XMP));
  const length = data.length + 2;
  return concat(bytes.subarray(0, 2), Uint8Array.of(0xff, 0xe1, length >> 8, length & 255), data, bytes.subarray(2));
}
