/**
 * Shared HTTP helpers for fixture/sample seed scripts.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

export function createSeedClient(apiBase) {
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

  async function uploadFile(datasetId, absPath, uploadName) {
    const bytes = readFileSync(absPath);
    const name = uploadName ?? path.basename(absPath);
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

  async function ensureDataset(name, stableId) {
    const { datasets } = await apiJson("GET", "/api/v1/datasets");
    let dataset = stableId
      ? datasets.find((d) => d.id === stableId)
      : undefined;
    if (!dataset) {
      dataset = datasets.find((d) => d.name === name);
    }
    if (!dataset) {
      const body = stableId ? { name, id: stableId } : { name };
      dataset = await apiJson("POST", "/api/v1/datasets", body);
    } else if (stableId && dataset.id !== stableId) {
      console.warn(
        `  note: dataset "${name}" id=${dataset.id} ≠ catalog stable id ${stableId}`,
      );
      console.warn(
        "        ECAN competences use stable ids — delete this dataset and re-run seed:samples to align, or register competences in ECAN lab.",
      );
    }
    return dataset;
  }

  return { apiJson, uploadFile, ingestSource, ensureDataset };
}

async function listDatasetSources(client, datasetId) {
  const body = await client.apiJson("GET", `/api/v1/datasets/${datasetId}/sources`);
  return body?.sources ?? [];
}

export async function seedCatalog(client, catalog, packRoot) {
  const dataset = await client.ensureDataset(
    catalog.datasetName,
    catalog.datasetId,
  );
  const existing = await listDatasetSources(client, dataset.id);
  const byLabel = new Map(existing.map((s) => [s.label, s]));
  const sourceIds = [];

  for (const row of catalog.fileSources ?? []) {
    const abs = path.resolve(packRoot, row.file);
    const uploadName = path.basename(abs);
    const prior = byLabel.get(uploadName);
    if (prior) {
      console.log(
        "  skip duplicate file:",
        uploadName,
        "→",
        prior.id,
        "ingest=",
        prior.ingestState ?? "none",
      );
      if (prior.ingestState !== "done") {
        sourceIds.push(prior.id);
      }
      continue;
    }
    const source = await client.uploadFile(dataset.id, abs);
    console.log("  file:", row.file, "→", source.id);
    sourceIds.push(source.id);
    byLabel.set(uploadName, source);
  }

  if (catalog.urlSource?.devHttpUrl) {
    try {
      const urlLabel =
        catalog.urlSource.pageFile != null
          ? path.basename(String(catalog.urlSource.pageFile))
          : new URL(catalog.urlSource.devHttpUrl).hostname;
      const priorUrl = [...byLabel.values()].find(
        (s) => s.kind === "url" && s.url === catalog.urlSource.devHttpUrl,
      );
      if (priorUrl) {
        console.log("  skip duplicate url:", catalog.urlSource.devHttpUrl);
        if (priorUrl.ingestState !== "done") sourceIds.push(priorUrl.id);
      } else {
      const source = await client.apiJson(
        "POST",
        `/api/v1/datasets/${dataset.id}/sources/url`,
        { url: catalog.urlSource.devHttpUrl },
      );
      console.log("  url:", catalog.urlSource.devHttpUrl, "→", source.id);
      sourceIds.push(source.id);
      byLabel.set(source.label ?? urlLabel, source);
      }
    } catch (err) {
      console.warn("  url skipped:", err instanceof Error ? err.message : err);
    }
  }

  if (catalog.apiSource?.url) {
    try {
      const body = {
        url: catalog.apiSource.url,
        headers: catalog.apiSource.headers ?? [],
      };
      const source = await client.apiJson(
        "POST",
        `/api/v1/datasets/${dataset.id}/sources/api`,
        body,
      );
      console.log("  api:", catalog.apiSource.url, "→", source.id);
      sourceIds.push(source.id);
    } catch (err) {
      console.warn("  api skipped:", err instanceof Error ? err.message : err);
    }
  }

  if (catalog.feedSource?.url) {
    try {
      const body = {
        url: catalog.feedSource.url,
        maxEntries: catalog.feedSource.maxEntries ?? 25,
      };
      const source = await client.apiJson(
        "POST",
        `/api/v1/datasets/${dataset.id}/sources/feed`,
        body,
      );
      console.log("  feed:", catalog.feedSource.url, "→", source.id);
      sourceIds.push(source.id);
    } catch (err) {
      console.warn("  feed skipped:", err instanceof Error ? err.message : err);
    }
  }

  let totalChunks = 0;
  for (const sourceId of sourceIds) {
    const result = await client.ingestSource(sourceId);
    totalChunks += result.chunkCount ?? 0;
    console.log("  ingested", sourceId, "chunks=", result.chunkCount);
  }

  return { dataset, totalChunks, sourceIds };
}