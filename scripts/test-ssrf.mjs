#!/usr/bin/env node
/**
 * SSRF guard smoke tests — run from repo root:
 *   node scripts/test-ssrf.mjs
 */
import {
  parseAndValidateUrl,
  validateUrlForFetch,
} from "../apps/api/src/fetch/safe-url-fetch.ts";

let failed = 0;

function assert(condition, label) {
  if (!condition) {
    console.error("FAIL:", label);
    failed += 1;
  } else {
    console.log("ok:", label);
  }
}

function assertThrows(fn, label) {
  try {
    fn();
    console.error("FAIL:", label, "(expected throw)");
    failed += 1;
  } catch {
    console.log("ok:", label);
  }
}

assertThrows(
  () => parseAndValidateUrl("ftp://example.com/x", false),
  "reject ftp",
);
assertThrows(
  () => parseAndValidateUrl("http://example.com/x", false),
  "reject http when disabled",
);
assert(
  parseAndValidateUrl("https://example.com/x", false).href.startsWith("https:"),
  "accept https",
);

try {
  await validateUrlForFetch("http://127.0.0.1/", true);
  console.error("FAIL: block 127.0.0.1");
  failed += 1;
} catch {
  console.log("ok: block 127.0.0.1");
}

try {
  await validateUrlForFetch("http://localhost/", true);
  console.error("FAIL: block localhost");
  failed += 1;
} catch {
  console.log("ok: block localhost");
}

try {
  await validateUrlForFetch("http://192.168.1.1/", true);
  console.error("FAIL: block 192.168.x");
  failed += 1;
} catch {
  console.log("ok: block 192.168.x");
}

if (failed > 0) {
  console.error(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log("\nAll SSRF smoke tests passed");