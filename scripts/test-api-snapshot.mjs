#!/usr/bin/env node
/**
 *   npm run test:api-snapshot
 * Requires: npm run fixtures:api (or fixture already running)
 */
import { fetchApiSnapshot } from "../apps/api/src/acquire/api-snapshot.ts";

const url = process.env.FIXTURE_API_URL ?? "http://127.0.0.1:9081/v1/crops";
const opts = {
  allowHttp: true,
  allowlistHosts: ["127.0.0.1", "localhost"],
  maxBytes: 2 * 1024 * 1024,
  timeoutMs: 10_000,
  maxRedirects: 5,
};

let failed = 0;
function assert(condition, label) {
  if (!condition) {
    console.error("FAIL:", label);
    failed += 1;
  } else {
    console.log("ok:", label);
  }
}

const token = process.env.FIXTURE_API_TOKEN ?? "bb-fixture-dev-token";

try {
  const snap = await fetchApiSnapshot(
    {
      url,
      maxPages: 1,
      pageQueryParam: "page",
      limitQueryParam: "limit",
      pageSize: 100,
      headers: [{ name: "Authorization", value: `Bearer ${token}` }],
    },
    opts,
  );
  assert(snap.text.includes("FIXTURE-API-8k2m"), "fixture marker");
  assert(snap.text.includes("crimson clover"), "crop record");
  assert(snap.recordCount >= 4, "record count");

  try {
    await fetchApiSnapshot(
      {
        url,
        maxPages: 1,
        pageQueryParam: "page",
        limitQueryParam: "limit",
        pageSize: 100,
      },
      opts,
    );
    console.error("FAIL: unauthenticated request should be rejected");
    failed += 1;
  } catch {
    console.log("ok: missing Authorization rejected");
  }
} catch (e) {
  console.error("FAIL: fetch", e instanceof Error ? e.message : e);
  console.error("Start mock API: npm run fixtures:api");
  process.exit(1);
}

if (failed > 0) process.exit(1);
console.log("\nAPI snapshot checks passed.");