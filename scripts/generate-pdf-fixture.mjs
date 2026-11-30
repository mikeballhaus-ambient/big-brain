#!/usr/bin/env node
/**
 * Writes fixtures/knowledge/organic-farming-notes.pdf (text-based QA PDF).
 *   node scripts/generate-pdf-fixture.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts } from "pdf-lib";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "fixtures/knowledge/organic-farming-notes.pdf");

const body = [
  "Small-scale organic vegetable farming",
  "",
  "Cover crops protect bare soil over winter. Crimson clover and winter rye are common",
  "choices in zone 6 kitchen gardens. Follow heavy feeders like tomatoes with legumes",
  "such as beans or peas that fix nitrogen.",
  "",
  "Crop rotation: leave at least three years before planting the same family in the same",
  "bed when space allows. Marker FIXTURE-PDF-4n8q.",
  "",
  "Page two — mulch and water",
  "",
  "Straw mulch conserves moisture around transplants. Drip irrigation early in the",
  "morning reduces leaf disease on tomatoes and cucurbits.",
];

async function main() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontSize = 11;
  const margin = 50;
  const lineHeight = fontSize * 1.4;
  let page = doc.addPage();
  let y = page.getHeight() - margin;

  for (const line of body) {
    if (y < margin + lineHeight) {
      page = doc.addPage();
      y = page.getHeight() - margin;
    }
    page.drawText(line, { x: margin, y, size: fontSize, font });
    y -= lineHeight;
  }

  const bytes = await doc.save();
  fs.writeFileSync(out, bytes);
  console.log(`Wrote ${out} (${bytes.length} bytes)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});