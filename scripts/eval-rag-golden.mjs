#!/usr/bin/env node
/**
 * Manual RAG retrieval eval (F3).
 * Requires: API up, companion has attached ready datasets with indexed chunks.
 *
 *   DATA_DIR=./data CHROMA_URL=http://127.0.0.1:8000 node scripts/eval-rag-golden.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { loadEnv } from "../apps/api/src/env.ts";
import { initDb } from "../apps/api/src/db/init.ts";
import { getCompanion } from "../apps/api/src/companion-store.ts";
import { retrieveRagHits } from "../apps/api/src/rag/retrieve.ts";
import { dockerDevHost } from "./docker-dev-host.mjs";

const goldenPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "eval",
  "golden-questions.json",
);
const golden = JSON.parse(readFileSync(goldenPath, "utf8"));

const host = dockerDevHost();
process.env.CHROMA_URL ??= `http://${host}:8000`;
process.env.LLM_URL ??= `http://${host}:8081/v1`;
process.env.EMBED_URL ??= `http://${host}:8082/v1`;
process.env.DATA_DIR ??= path.join(process.cwd(), "data");
const env = loadEnv();

initDb(env.DATA_DIR);
const companion = getCompanion(env);
const datasetIds = companion.datasetIds;

if (datasetIds.length === 0) {
  console.warn("No datasets on companion — attach + ingest before eval.");
  process.exit(2);
}

let failed = 0;
for (const row of golden) {
  const { hits } = await retrieveRagHits(
    env,
    row.question,
    datasetIds,
    companion.ragTopK,
  );
  const kw = (row.expectKeyword ?? "").trim().toLowerCase();
  let pass = hits.length > 0;
  if (kw) {
    pass =
      pass &&
      hits.some((h) => h.snippet.toLowerCase().includes(kw));
  }
  const status = pass ? "PASS" : "FAIL";
  if (!pass) failed += 1;
  console.log(
    `${status} [${row.id}] hits=${hits.length}` +
      (kw ? ` kw="${row.expectKeyword}"` : "") +
      (row.note ? ` — ${row.note}` : ""),
  );
  if (hits[0]) {
    console.log(`       top: ${hits[0].snippet.slice(0, 80)}…`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} golden question(s) failed`);
  process.exit(1);
}
console.log("\nAll golden retrieval checks passed");