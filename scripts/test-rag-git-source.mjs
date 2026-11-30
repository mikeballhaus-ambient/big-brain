#!/usr/bin/env node
/**
 * Verify git-acquired repo chunks participate in RAG retrieval.
 *   npm run test:rag-git
 */
import { loadEnv } from "../apps/api/src/env.ts";
import { initDb } from "../apps/api/src/db/init.ts";
import { getCompanion } from "../apps/api/src/companion-store.ts";
import { countChunksForSource } from "../apps/api/src/ingest/chroma-source-indexed.ts";
import { retrieveRagHits } from "../apps/api/src/rag/retrieve.ts";
import { dockerDevHost } from "./docker-dev-host.mjs";

const host = dockerDevHost();
process.env.CHROMA_URL ??= `http://${host}:8000`;
process.env.LLM_URL ??= `http://${host}:8081/v1`;
process.env.EMBED_URL ??= `http://${host}:8082/v1`;
process.env.DATA_DIR ??= "./data";

const env = loadEnv();
initDb(env.DATA_DIR);
const companion = getCompanion(env);

if (companion.datasetIds.length === 0) {
  console.error("No datasets attached to companion.");
  process.exit(2);
}

const db = (await import("../apps/api/src/db/init.ts")).getDb();
const git = db
  .prepare(
    `SELECT s.id, s.label, s.dataset_id, d.vector_collection_name, d.name AS dataset_name
     FROM sources s
     JOIN datasets d ON d.id = s.dataset_id
     WHERE s.kind = 'git' AND s.extract_status = 'ready'
     ORDER BY s.updated_at DESC LIMIT 1`,
  )
  .get();

if (!git) {
  console.error("No ready git source in database.");
  process.exit(2);
}

const chunkCount = await countChunksForSource(
  env,
  git.vector_collection_name,
  git.id,
);
console.log("Git source:", git.label);
console.log("Dataset:", git.dataset_name);
console.log("Chroma chunks for git sourceId:", chunkCount);

if (chunkCount === 0) {
  console.error("FAIL: git source has zero vectors — re-run Ingest for this source.");
  process.exit(1);
}

const question =
  process.env.RAG_GIT_QUESTION ??
  "Do you have access to a snapshot of the GitHub repo THE-LAB?";
const datasetIds = companion.datasetIds.includes(git.dataset_id)
  ? companion.datasetIds
  : [...companion.datasetIds, git.dataset_id];

const { hits } = await retrieveRagHits(env, question, datasetIds, companion.ragTopK);
const gitHits = hits.filter((h) => h.sourceId === git.id);

console.log(`\nQuestion: ${question}`);
console.log(`RAG hits: ${hits.length}, from git source: ${gitHits.length}`);
for (const h of gitHits.slice(0, 3)) {
  console.log(`  - [${h.sourceKind}] ${h.sourceLabel}: ${h.snippet.slice(0, 90)}…`);
}

if (gitHits.length === 0) {
  console.error("FAIL: retrieval returned no chunks from the git source.");
  process.exit(1);
}

console.log("\nOK: git repo snapshot is in the vector store and retrievable via RAG.");