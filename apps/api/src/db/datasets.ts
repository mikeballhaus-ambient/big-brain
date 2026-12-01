import { randomUUID } from "node:crypto";
import {
  type CreateDatasetRequest,
  type Dataset,
  DatasetSchema,
  type DatasetStatus,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { countChunksInCollection } from "../ingest/chroma-source-indexed.js";
import { getDb } from "./init.js";

type DatasetRow = {
  id: string;
  name: string;
  vector_collection_name: string;
  parse_profile_id: string | null;
  parse_profile_version: number;
  chunk_count: number;
  status: DatasetStatus;
  created_at: string;
  updated_at: string;
};

function rowToDataset(row: DatasetRow): Dataset {
  return DatasetSchema.parse({
    id: row.id,
    name: row.name,
    vectorCollectionName: row.vector_collection_name,
    parseProfileId: row.parse_profile_id,
    parseProfileVersion: row.parse_profile_version,
    chunkCount: row.chunk_count,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function listDatasets(): Dataset[] {
  const rows = getDb()
    .prepare(
      `SELECT id, name, vector_collection_name, parse_profile_id, parse_profile_version,
              chunk_count, status, created_at, updated_at
       FROM datasets
       ORDER BY updated_at DESC`,
    )
    .all() as DatasetRow[];
  return rows.map(rowToDataset);
}

export function getDatasetById(id: string): Dataset | undefined {
  const row = getDb()
    .prepare(
      `SELECT id, name, vector_collection_name, parse_profile_id, parse_profile_version,
              chunk_count, status, created_at, updated_at
       FROM datasets WHERE id = ?`,
    )
    .get(id) as DatasetRow | undefined;
  return row ? rowToDataset(row) : undefined;
}

export function createDataset(input: CreateDatasetRequest): Dataset {
  if (input.id) {
    const existing = getDatasetById(input.id);
    if (existing) return existing;
  }
  const id = input.id ?? randomUUID();
  const now = new Date().toISOString();
  const vectorCollectionName = `dataset_${id}`;
  const parseProfileId = input.parseProfileId ?? null;

  getDb()
    .prepare(
      `INSERT INTO datasets (
        id, name, vector_collection_name, parse_profile_id, parse_profile_version,
        chunk_count, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 1, 0, 'empty', ?, ?)`,
    )
    .run(
      id,
      input.name,
      vectorCollectionName,
      parseProfileId,
      now,
      now,
    );

  return getDatasetById(id)!;
}

/** Total chunks from the latest successful ingest job per source (re-ingest replaces prior totals). */
export function syncDatasetChunkCountFromJobs(datasetId: string): void {
  const row = getDb()
    .prepare(
      `SELECT COALESCE(SUM(j.stats_chunks), 0) AS total
       FROM ingest_jobs j
       INNER JOIN (
         SELECT source_id, MAX(created_at) AS max_created
         FROM ingest_jobs
         WHERE dataset_id = ? AND state = 'done'
         GROUP BY source_id
       ) latest
         ON j.source_id = latest.source_id
        AND j.created_at = latest.max_created
       WHERE j.dataset_id = ? AND j.state = 'done'`,
    )
    .get(datasetId, datasetId) as { total: number };
  const now = new Date().toISOString();
  getDb()
    .prepare(`UPDATE datasets SET chunk_count = ?, updated_at = ? WHERE id = ?`)
    .run(row.total, now, datasetId);
}

/** Set dataset `chunk_count` from Chroma collection size (authoritative after upsert). */
export async function syncDatasetChunkCountFromChroma(
  env: Env,
  datasetId: string,
): Promise<number> {
  const dataset = getDatasetById(datasetId);
  if (!dataset) return 0;
  const chromaTotal = await countChunksInCollection(
    env,
    dataset.vectorCollectionName,
  );
  syncDatasetChunkCountFromJobs(datasetId);
  const fromJobs = getDatasetById(datasetId)?.chunkCount ?? 0;
  const total = chromaTotal > 0 ? chromaTotal : fromJobs;
  const now = new Date().toISOString();
  getDb()
    .prepare(`UPDATE datasets SET chunk_count = ?, updated_at = ? WHERE id = ?`)
    .run(total, now, datasetId);
  return total;
}