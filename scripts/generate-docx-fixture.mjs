#!/usr/bin/env node
/**
 * Writes fixtures/knowledge/organic-farming-notes.docx for QA.
 *   node scripts/generate-docx-fixture.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Document, Packer, Paragraph, TextRun } from "docx";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "fixtures/knowledge/organic-farming-notes.docx");

const doc = new Document({
  sections: [
    {
      children: [
        new Paragraph({
          children: [
            new TextRun(
              "Organic soil care notes. Marker FIXTURE-DOCX-9k2m. Crimson clover under-sow before frost.",
            ),
          ],
        }),
      ],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
fs.writeFileSync(out, buffer);
console.log(`Wrote ${out} (${buffer.byteLength} bytes)`);