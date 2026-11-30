import { randomUUID } from "node:crypto";
import type { Env } from "../env.js";
import {
  chromaHasChunksForSource,
  countChunksForSource,
} from "../ingest/chroma-source-indexed.js";
import { syncDatasetChunkCountFromJobs } from "./datasets.js";
import { getLatestIngestStateForSource, updateIngestJob } from "./ingest-jobs.js";
import { getDb } from "./init.js";

type SourceRow = {
  id: string;
  dataset_id: string;
  vector_collection_name: string;
};

/** Re-link ingest metadata when `ingest_jobs` were cleared by a sources-table migration. */
export async function repairIngestJobsFromChroma(env: Env): Promise<number> {
  const rows = getDb()
    .prepare(
      `SELECT s.id, s.dataset_id, d.vector_collection_name
       FROM sources s
       JOIN datasets d ON d.id = s.dataset_id
       WHERE s.extract_status = 'ready'`,
    )
    .all() as SourceRow[];

  const insert = getDb().prepare(
    `INSERT INTO ingest_jobs (
      id, source_id, dataset_id, state, stats_chunks, error_message, created_at, updated_at
    ) VALUES (?, ?, ?, 'done', ?, NULL, ?, ?)`,
  );

  const now = new Date().toISOString();
  let repaired = 0;
  const datasetsTouched = new Set<string>();

  for (const row of rows) {
    const state = getLatestIngestStateForSource(row.id);
    if (state === "done") continue;
    const indexed = await chromaHasChunksForSource(
      env,
      row.vector_collection_name,
      row.id,
    );
    if (!indexed) continue;
    const chunkCount = await countChunksForSource(
      env,
      row.vector_collection_name,
      row.id,
    );
    insert.run(
      randomUUID(),
      row.id,
      row.dataset_id,
      chunkCount > 0 ? chunkCount : null,
      now,
      now,
    );
    repaired += 1;
    datasetsTouched.add(row.dataset_id);
  }

  const backfillRows = getDb()
    .prepare(
      `SELECT j.id, j.source_id, j.dataset_id, d.vector_collection_name
       FROM ingest_jobs j
       JOIN sources s ON s.id = j.source_id
       JOIN datasets d ON d.id = j.dataset_id
       WHERE j.state = 'done' AND j.stats_chunks IS NULL`,
    )
    .all() as {
      id: string;
      source_id: string;
      dataset_id: string;
      vector_collection_name: string;
    }[];

  let backfilled = 0;
  for (const job of backfillRows) {
    const chunkCount = await countChunksForSource(
      env,
      job.vector_collection_name,
      job.source_id,
    );
    if (chunkCount <= 0) continue;
    updateIngestJob(job.id, { statsChunks: chunkCount });
    backfilled += 1;
    datasetsTouched.add(job.dataset_id);
  }

  for (const datasetId of datasetsTouched) {
    syncDatasetChunkCountFromJobs(datasetId);
  }

  if (repaired > 0 || backfilled > 0) {
    console.warn(
      `[big-brain] Ingest metadata repair: ${repaired} job(s) restored, ${backfilled} chunk count(s) backfilled from Chroma.`,
    );
  }
  return repaired + backfilled;
}