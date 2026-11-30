#!/usr/bin/env node
/**
 *   npm run test:feed-snapshot
 * Requires: npm run fixtures:feed (or server already on :9082)
 */
import { fetchFeedSnapshot } from "../apps/api/src/acquire/feed-snapshot.ts";

const rssUrl =
  process.env.FIXTURE_FEED_RSS_URL ?? "http://127.0.0.1:9082/ag-updates.rss.xml";
const atomUrl =
  process.env.FIXTURE_FEED_ATOM_URL ?? "http://127.0.0.1:9082/ag-updates.atom.xml";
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

try {
  const rss = await fetchFeedSnapshot({ url: rssUrl, maxEntries: 10 }, opts);
  assert(rss.feedFormat === "rss", "rss format");
  assert(rss.text.includes("FIXTURE-FEED-7m3k"), "rss marker");
  assert(rss.text.includes("Crimson clover"), "rss entry body");
  assert(rss.entryCount >= 3, "rss entry count");

  const atom = await fetchFeedSnapshot({ url: atomUrl, maxEntries: 5 }, opts);
  assert(atom.feedFormat === "atom", "atom format");
  assert(atom.text.includes("FIXTURE-FEED-7m3k"), "atom marker");
} catch (e) {
  console.error("Feed snapshot error:", e);
  failed += 1;
  console.error("Start mock feeds: npm run fixtures:feed");
}

if (failed > 0) process.exit(1);
console.log("\nFeed snapshot checks passed.");