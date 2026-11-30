#!/usr/bin/env node
/**
 * HTML → text smoke test using the knowledge URL fixture.
 *   npm run test:url-parse
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { htmlToText } from "../apps/api/src/fetch/safe-url-fetch.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.join(
  __dirname,
  "../fixtures/knowledge/http/big-brain-fixture-article.html",
);

let failed = 0;

function assert(condition, label) {
  if (!condition) {
    console.error("FAIL:", label);
    failed += 1;
  } else {
    console.log("ok:", label);
  }
}

function assertNotIncludes(haystack, needle, label) {
  if (haystack.includes(needle)) {
    console.error("FAIL:", label, `(found "${needle}")`);
    failed += 1;
  } else {
    console.log("ok:", label);
  }
}

const html = fs.readFileSync(fixturePath, "utf8");
const { text, title } = htmlToText(html);

assert(title?.includes("Cover crops for small vegetable farms"), "title parsed");
assert(text.includes("crimson clover"), "body keeps article vocabulary");
assert(text.includes("three-year rotation block"), "body keeps rotation heading phrase");
assert(text.includes("Nightshades (tomato, pepper)"), "table cell text survives tag strip");
assert(text.includes("FIXTURE-URL-7k2m"), "fixture marker preserved");
assert(text.includes("soil microbiome"), "blockquote text preserved");
assert(text.includes("Buckwheat"), "ordered list item preserved");

assertNotIncludes(text, "TRACKING_BEACON_9f3a", "inline script stripped");
assertNotIncludes(text, "LD_JSON_SECRET_PHRASE_DO_NOT_INDEX", "JSON-LD script stripped");
assertNotIncludes(text, "STYLE_INJECTION_XYZ", "style block not inlined into text");

// Documented v1 limitation — alt text not in extract yet
assert(!text.includes("Crimson clover blooming between raised beds"), "img alt not extracted (v1)");

if (failed > 0) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nAll URL HTML parse checks passed.");