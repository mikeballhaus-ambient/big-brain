#!/usr/bin/env node
/**
 * First-run sample content while npm run dev is up.
 *
 * Waits for API health, then runs seed:samples logic only when the workspace
 * has no datasets yet (new clone / empty data/). Set DEV_AUTO_SEED_SAMPLES=0 to disable.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSeedClient } from "./lib/seed-api.mjs";
import {
  expectedSampleDatasetNames,
  loadSamplePackIndex,
} from "./lib/sample-pack-index.mjs";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const apiBase =
  process.env.SEED_API_BASE ?? process.env.API_BASE ?? "http://127.0.0.1:4101";
const deadline = Date.now() + 600_000;

function autoSeedEnabled() {
  const v = process.env.DEV_AUTO_SEED_SAMPLES;
  if (v === "0" || v === "false" || v === "no") return false;
  return true;
}

async function waitForApi() {
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${apiBase}/api/v1/health`);
      if (res.ok) return true;
    } catch {
      // API still starting
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  console.warn("[dev-auto-seed] API not ready — skip (run npm run seed:samples later)");
  return false;
}

async function main() {
  if (!autoSeedEnabled()) {
    console.log("[dev-auto-seed] disabled (DEV_AUTO_SEED_SAMPLES=0)");
    return;
  }

  const ready = await waitForApi();
  if (!ready) return;

  const client = createSeedClient(apiBase);
  const { datasets } = await client.apiJson("GET", "/api/v1/datasets");
  if (datasets.length > 0) {
    console.log(
      "[dev-auto-seed] workspace has datasets — skip (npm run seed:samples to add samples)",
    );
    return;
  }

  const index = loadSamplePackIndex(repoRoot);
  const expected = expectedSampleDatasetNames(repoRoot, index);
  console.log(
    "[dev-auto-seed] empty workspace — seeding samples:",
    expected.join(", "),
  );

  const { runSampleSeed } = await import("./seed-sample-packs.mjs");
  await runSampleSeed({ apiBase, repoRoot, index });
  console.log("[dev-auto-seed] done");
}

main().catch((err) => {
  console.error("[dev-auto-seed] failed:", err instanceof Error ? err.message : err);
  console.error("          Fix and run: npm run seed:samples");
});