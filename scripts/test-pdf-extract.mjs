#!/usr/bin/env node
/**
 * PDF extract smoke test — run from repo root:
 *   npm run test:pdf-extract
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractPdfText, pageNumberFromChunkText } from "../apps/api/src/acquire/pdf-extract.ts";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

let failed = 0;

function assert(condition, label) {
  if (!condition) {
    console.error("FAIL:", label);
    failed += 1;
  } else {
    console.log("ok:", label);
  }
}

const good = path.join(root, "fixtures/knowledge/organic-farming-notes.pdf");
if (!fs.existsSync(good)) {
  console.error("Missing fixture — run: node scripts/generate-pdf-fixture.mjs");
  process.exit(1);
}

const { text, pageCount } = await extractPdfText(fs.readFileSync(good));

assert(pageCount >= 1, "page count");
assert(text.includes("FIXTURE-PDF-4n8q"), "fixture marker");
assert(text.includes("--- Page 1 ---"), "page 1 marker");
assert(text.includes("Crimson clover"), "body text");
assert(pageNumberFromChunkText(text) === 1, "pageNumberFromChunkText");

const emptyBuf = fs.readFileSync(
  path.join(root, "fixtures/knowledge/future-types/sample.pdf"),
);
const empty = await extractPdfText(emptyBuf);
assert(!empty.text.trim(), "blank sample.pdf has no extractable text");

if (failed > 0) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nAll PDF extract checks passed.");