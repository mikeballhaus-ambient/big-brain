#!/usr/bin/env node
/**
 * Seed all public sample dataset packs + default personality.
 *
 * Prerequisites: npm run dev; optional fixtures:http, fixtures:api, fixtures:feed
 *
 *   npm run seed:samples
 *   SAMPLE_PERSONALITY=storyteller npm run seed:samples
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSeedClient, seedCatalog } from "./lib/seed-api.mjs";
import { loadSamplePackIndex } from "./lib/sample-pack-index.mjs";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultApiBase =
  process.env.SEED_API_BASE ?? process.env.API_BASE ?? "http://127.0.0.1:4101";

/**
 * @param {{ apiBase?: string, repoRoot?: string, index?: object, presetArg?: string }} [opts]
 */
export async function runSampleSeed(opts = {}) {
  const base = opts.apiBase ?? defaultApiBase;
  const root = opts.repoRoot ?? repoRoot;
  const index = opts.index ?? loadSamplePackIndex(root);

  const client = createSeedClient(base);
  const attachIds = [];

  for (const pack of index.packs) {
    const packRoot = path.resolve(
      path.join(root, "fixtures/sample-packs"),
      pack.dir,
    );
    const catalogPath = path.join(packRoot, pack.catalogFile ?? "catalog.json");
    const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
    console.log("\n=== Pack:", pack.id, "—", catalog.datasetName);
    const { dataset, totalChunks } = await seedCatalog(client, catalog, packRoot);
    console.log("  dataset", dataset.id, "chunks", totalChunks);
    const attachList = index.attachPackIds ?? (index.attachPackId ? [index.attachPackId] : []);
    if (attachList.includes(pack.id)) {
      attachIds.push(dataset.id);
    }
  }

  if (attachIds.length > 0) {
    await client.apiJson("PATCH", "/api/v1/companion", {
      addDatasetIds: attachIds,
    });
    console.log("\nAttached to agent:", attachIds.join(", "));
  }

  const presetArg =
    opts.presetArg ??
    (process.env.SAMPLE_PERSONALITY?.trim() || undefined);
  await import("./seed-personalities.mjs").then((m) =>
    m.applyPersonalityPreset(client, presetArg),
  );

  console.log(
    "\nDone. Try: book questions (Carol / Frankenstein) or ask about FIXTURE-TROUBLESHOOT-3n7q.",
  );
}

async function main() {
  const health = await fetch(`${defaultApiBase}/api/v1/health`);
  if (!health.ok) {
    console.error(`API not reachable at ${defaultApiBase} — start npm run dev first.`);
    process.exit(2);
  }
  await runSampleSeed();
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}