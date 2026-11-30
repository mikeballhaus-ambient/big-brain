#!/usr/bin/env node
/**
 *   npm run test:word-extract
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractDocxText } from "../apps/api/src/acquire/word-extract.ts";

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

const good = path.join(root, "fixtures/knowledge/organic-farming-notes.docx");
if (!fs.existsSync(good)) {
  console.error("Missing fixture — run: node scripts/generate-docx-fixture.mjs");
  process.exit(1);
}

const buffer = fs.readFileSync(good);
const { text } = await extractDocxText(buffer);
assert(text.includes("FIXTURE-DOCX-9k2m"), "fixture marker");
assert(text.includes("Crimson clover"), "body text");

const empty = Buffer.from("not a docx");
try {
  await extractDocxText(empty);
  console.error("FAIL: invalid bytes should throw");
  failed += 1;
} catch {
  console.log("ok: invalid docx rejected");
}

if (failed > 0) process.exit(1);
console.log("\nWord extract checks passed.");