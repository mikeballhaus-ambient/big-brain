import { randomUUID } from "node:crypto";
import {
  type IngestJob,
  IngestJobSchema,
  type IngestJobState,
} from "@big-brain/shared";
import { getDb } from "./init.js";

type IngestJobRow = {
  id: string;
  source_id: string;
  dataset_id: string;
  state: IngestJobState;
  stats_chunks: number | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  source_label?: string;
};

function rowToJob(row: IngestJobRow): IngestJob {
  return IngestJobSchema.parse({
    id: row.id,
    sourceId: row.source_id,
    datasetId: row.dataset_id,
    state: row.state,
    statsChunks: row.stats_chunks,
    errorMessage: row.error_message,
    sourceLabel: row.source_label,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function getLatestIngestStateForSource(
  sourceId: string,
): "none" | IngestJobState {
  const done = getDb()
    .prepare(
      `SELECT 1 FROM ingest_jobs WHERE source_id = ? AND state = 'done' LIMIT 1`,
    )
    .get(sourceId);
  if (done) return "done";

  const row = getDb()
    .prepare(
      `SELECT state FROM ingest_jobs WHERE source_id = ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(sourceId) as { state: IngestJobState } | undefined;
  return row?.state ?? "none";
}

export function createIngestJob(sourceId: string, datasetId: string): IngestJob {
  const id = randomUUID();
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO ingest_jobs (
        id, source_id, dataset_id, state, stats_chunks, error_message, created_at, updated_at
      ) VALUES (?, ?, ?, 'queued', NULL, NULL, ?, ?)`,
    )
    .run(id, sourceId, datasetId, now, now);
  return getIngestJobById(id)!;
}

export function getIngestJobById(id: string): IngestJob | undefined {
  const row = getDb()
    .prepare(
      `SELECT id, source_id, dataset_id, state, stats_chunks, error_message, created_at, updated_at
       FROM ingest_jobs WHERE id = ?`,
    )
    .get(id) as IngestJobRow | undefined;
  return row ? rowToJob(row) : undefined;
}

export function updateIngestJob(
  id: string,
  patch: {
    state?: IngestJobState;
    statsChunks?: number | null;
    errorMessage?: string | null;
  },
): IngestJob | undefined {
  const current = getIngestJobById(id);
  if (!current) return undefined;
  const now = new Date().toISOString();
  const state = patch.state ?? current.state;
  const statsChunks =
    patch.statsChunks !== undefined ? patch.statsChunks : current.statsChunks;
  const errorMessage =
    patch.errorMessage !== undefined ? patch.errorMessage : current.errorMessage;

  getDb()
    .prepare(
      `UPDATE ingest_jobs SET state = ?, stats_chunks = ?, error_message = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(state, statsChunks, errorMessage, now, id);

  return getIngestJobById(id);
}

export function listIngestJobsByDataset(
  datasetId: string,
  limit = 20,
): IngestJob[] {
  const rows = getDb()
    .prepare(
      `SELECT j.id, j.source_id, j.dataset_id, j.state, j.stats_chunks,
              j.error_message, j.created_at, j.updated_at, s.label AS source_label
       FROM ingest_jobs j
       JOIN sources s ON s.id = j.source_id
       WHERE j.dataset_id = ?
       ORDER BY j.created_at DESC
       LIMIT ?`,
    )
    .all(datasetId, limit) as IngestJobRow[];
  return rows.map(rowToJob);
}