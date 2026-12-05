// Marks AI-made photos as such (src/lib/ai-photo.ts, ADR 0021): every on-model photo in public/img/looks/ and its
// copies for the product feeds in public/catalog/img/looks/. Safe to run again: a marked file is left as it is.
// Run from apps/website: node scripts/mark-ai-photos.ts
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { hasAiMark, markJpeg, markWebp } from "../src/lib/ai-photo.ts";

const dirs = ["public/img/looks", "public/catalog/img/looks"];
let marked = 0;
for (const dir of dirs) {
  let files: string[] = [];
  try {
    files = readdirSync(dir);
  } catch {
    continue;
  }
  for (const name of files) {
    const path = `${dir}/${name}`;
    const bytes = new Uint8Array(readFileSync(path));
    if (hasAiMark(bytes)) continue;
    const out = name.endsWith(".webp") ? markWebp(bytes) : name.endsWith(".jpg") ? markJpeg(bytes) : null;
    if (!out) continue;
    writeFileSync(path, out);
    marked += 1;
  }
}
process.stdout.write(`mark-ai-photos: ${marked} file(s) marked\n`);
