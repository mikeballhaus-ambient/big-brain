#!/usr/bin/env node
/**
 * Remove duplicate sources on a dataset (same label / filename).
 * Keeps the best row: indexed (done) > ready > newest updatedAt.
 *
 *   npm run dedupe:sources
 *   DEDUPE_DATASET_NAME="Big Brain guide" npm run dedupe:sources
 */
const apiBase =
  process.env.SEED_API_BASE ?? process.env.API_BASE ?? "http://127.0.0.1:4101";
const datasetFilter = process.env.DEDUPE_DATASET_NAME?.trim();

async function apiJson(method, pathname, body) {
  const res = await fetch(`${apiBase}${pathname}`, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (method === "DELETE" && res.status === 204) return null;
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(`${method} ${pathname} → ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

function rank(s) {
  if (s.ingestState === "done") return 3;
  if (s.extractStatus === "ready") return 2;
  return 1;
}

function pickKeeper(group) {
  return [...group].sort((a, b) => {
    const dr = rank(b) - rank(a);
    if (dr !== 0) return dr;
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  })[0];
}

async function main() {
  const health = await fetch(`${apiBase}/api/v1/health`);
  if (!health.ok) {
    console.error("API not reachable — start npm run dev first.");
    process.exit(2);
  }

  const { datasets } = await apiJson("GET", "/api/v1/datasets");
  const targets = datasetFilter
    ? datasets.filter((d) => d.name === datasetFilter)
    : datasets;

  let removed = 0;
  for (const ds of targets) {
    const body = await apiJson("GET", `/api/v1/datasets/${ds.id}/sources`);
    const sources = body?.sources ?? [];
    const byLabel = new Map();
    for (const s of sources) {
      const key = s.label.trim() || s.id;
      if (!byLabel.has(key)) byLabel.set(key, []);
      byLabel.get(key).push(s);
    }
    for (const [label, group] of byLabel) {
      if (group.length < 2) continue;
      const keep = pickKeeper(group);
      const drop = group.filter((s) => s.id !== keep.id);
      console.log(`\n${ds.name} — "${label}": keep ${keep.id} (${keep.ingestState}), remove ${drop.length}`);
      for (const s of drop) {
        await apiJson("DELETE", `/api/v1/sources/${s.id}`);
        removed += 1;
        console.log("  deleted", s.id, s.ingestState);
      }
    }
  }

  console.log(removed === 0 ? "\nNo duplicate sources found." : `\nRemoved ${removed} duplicate source(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});