#!/usr/bin/env node
/**
 *   npm run test:git-snapshot
 * Hits public GitHub (network). Override:
 *   GIT_SNAPSHOT_REPO_URL=https://github.com/owner/repo
 */
import { fetchGitSnapshot } from "../apps/api/src/acquire/git-snapshot.ts";

const url =
  process.env.GIT_SNAPSHOT_REPO_URL ?? "https://github.com/octocat/Hello-World";
const opts = {
  allowHttp: false,
  allowlistHosts: [],
  maxBytes: 15 * 1024 * 1024,
  contentMaxBytes: 32 * 1024 * 1024,
  timeoutMs: 60_000,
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
  const snap = await fetchGitSnapshot(
    { url, ref: "master", maxFiles: 20 },
    opts,
  );
  assert(snap.fileCount >= 1, "at least one text file");
  assert(snap.text.includes("## File:"), "file markers");
  assert(snap.repoLabel === "octocat/Hello-World", "repo label");
} catch (e) {
  console.error("Git snapshot error:", e);
  failed += 1;
}

if (failed > 0) process.exit(1);
console.log("\nGit snapshot checks passed.");