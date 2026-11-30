#!/usr/bin/env node
/**
 * Seed the mock knowledge dataset via running API (file + optional URL sources, ingest, attach).
 *
 * Prerequisites: npm run dev (or API on :4101), Chroma up, optional npm run fixtures:http for URL.
 *
 *   npm run seed:fixtures
 *   SEED_INCLUDE_URL=0 npm run seed:fixtures   # files only
 *   FIXTURE_URL=https://... npm run seed:fixtures
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtureRoot = path.join(repoRoot, "fixtures", "knowledge");
const catalog = JSON.parse(
  readFileSync(path.join(fixtureRoot, "catalog.json"), "utf8"),
);

const apiBase =
  process.env.SEED_API_BASE ?? process.env.API_BASE ?? "http://127.0.0.1:4101";
const includeUrl = process.env.SEED_INCLUDE_URL !== "0";
const fixtureUrl =
  process.env.FIXTURE_URL ?? catalog.urlSource?.devHttpUrl ?? "";
const datasetName = process.env.SEED_DATASET_NAME ?? catalog.datasetName;

async function apiJson(method, pathname, body) {
  const res = await fetch(`${apiBase}${pathname}`, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(
      `${method} ${pathname} → ${res.status}: ${typeof data === "object" ? JSON.stringify(data) : data}`,
    );
  }
  return data;
}

async function uploadFile(datasetId, relativeFile) {
  const abs = path.join(fixtureRoot, relativeFile);
  const bytes = readFileSync(abs);
  const name = path.basename(relativeFile);
  const form = new FormData();
  form.append("file", new Blob([bytes]), name);
  const res = await fetch(`${apiBase}/api/v1/datasets/${datasetId}/sources/file`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`upload ${name}: ${JSON.stringify(data)}`);
  return data;
}

async function addUrl(datasetId, url) {
  return apiJson("POST", `/api/v1/datasets/${datasetId}/sources/url`, { url });
}

async function ingestSource(sourceId) {
  const suggest = await apiJson("POST", `/api/v1/sources/${sourceId}/suggest`, {});
  const chunking = suggest.chunking ?? {
    strategy: "paragraph",
    maxChars: 1200,
    overlapChars: 150,
  };
  await apiJson("POST", `/api/v1/sources/${sourceId}/preview`, { chunking });
  return apiJson("POST", `/api/v1/sources/${sourceId}/commit`, { chunking });
}

async function main() {
  const health = await fetch(`${apiBase}/api/v1/health`);
  if (!health.ok) {
    console.error(`API not reachable at ${apiBase} — start npm run dev first.`);
    process.exit(2);
  }

  const { datasets } = await apiJson("GET", "/api/v1/datasets");
  let dataset = datasets.find((d) => d.name === datasetName);
  if (!dataset) {
    dataset = await apiJson("POST", "/api/v1/datasets", { name: datasetName });
    console.log("Created dataset", dataset.id, dataset.name);
  } else {
    console.log("Using existing dataset", dataset.id, dataset.name);
  }

  const sourceIds = [];

  for (const row of catalog.fileSources) {
    const source = await uploadFile(dataset.id, row.file);
    console.log("  file:", row.file, "→", source.id);
    sourceIds.push(source.id);
  }

  if (includeUrl && fixtureUrl) {
    try {
      const preview = await apiJson(
        "POST",
        `/api/v1/datasets/${dataset.id}/sources/url/preview`,
        { url: fixtureUrl },
      );
      if (!String(preview.sample ?? "").includes(catalog.urlSource?.marker ?? "FIXTURE")) {
        console.warn("URL preview missing fixture marker — wrong page?");
      }
      const source = await addUrl(dataset.id, fixtureUrl);
      console.log("  url:", fixtureUrl, "→", source.id);
      sourceIds.push(source.id);
    } catch (err) {
      console.warn(
        "URL source skipped:",
        err instanceof Error ? err.message : err,
      );
      console.warn(
        "  Run: npm run fixtures:http (and restart API with URL allowlist via npm run dev)",
      );
    }
  }

  let totalChunks = 0;
  for (const sourceId of sourceIds) {
    const result = await ingestSource(sourceId);
    totalChunks += result.chunkCount ?? 0;
    console.log("  ingested", sourceId, "chunks=", result.chunkCount);
  }

  await apiJson("PATCH", "/api/v1/companion", {
    addDatasetIds: [dataset.id],
  });
  console.log("\nAttached dataset to companion. Total chunks:", totalChunks);
  console.log("Next: npm run eval:rag");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});