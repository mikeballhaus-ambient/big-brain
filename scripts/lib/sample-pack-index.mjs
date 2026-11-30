/**
 * Load fixtures/sample-packs/index.json and catalog dataset names.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * @param {string} repoRoot
 */
export function loadSamplePackIndex(repoRoot) {
  const indexPath = path.join(repoRoot, "fixtures/sample-packs/index.json");
  return JSON.parse(readFileSync(indexPath, "utf8"));
}

/**
 * @param {string} repoRoot
 * @param {ReturnType<typeof loadSamplePackIndex>} index
 */
export function expectedSampleDatasetNames(repoRoot, index) {
  const packsRoot = path.join(repoRoot, "fixtures/sample-packs");
  const names = [];
  for (const pack of index.packs ?? []) {
    const packRoot = path.resolve(packsRoot, pack.dir);
    const catalogPath = path.join(packRoot, pack.catalogFile ?? "catalog.json");
    const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
    if (catalog.datasetName) names.push(catalog.datasetName);
  }
  return names;
}