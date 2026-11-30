import type { Env } from "../env.js";
import type { Dataset, Source } from "@big-brain/shared";
import {
  getDatasetById,
  syncDatasetChunkCountFromChroma,
  syncDatasetChunkCountFromJobs,
} from "../db/datasets.js";
import { getSourceById, getSourceExtractStorageKey } from "../db/sources.js";
import {
  createIngestJob,
  updateIngestJob,
} from "../db/ingest-jobs.js";
import { readExtractArtifact } from "../lib/blobs.js";
import { pageNumberFromChunkText } from "../acquire/pdf-extract.js";
import { chunkText } from "./chunk-text.js";
import { resolveChunking } from "./chunking-params.js";
import type { IngestChunking } from "@big-brain/shared";
import { embedTexts } from "./embed.js";
import { deleteChunksBySourceId, upsertChunks } from "./chroma-store.js";
import { getLatestIngestStateForSource } from "../db/ingest-jobs.js";
import { getDb } from "../db/init.js";
import { broadcast } from "../ws/hub.js";

const PREVIEW_LIMIT = 10;

export type ChunkPreview = {
  index: number;
  text: string;
  charCount: number;
};

function loadExtract(env: Env, sourceId: string): { source: Source; text: string } {
  const source = getSourceById(sourceId);
  if (!source) throw new Error("Source not found");
  if (source.extractStatus !== "ready") {
    throw new Error("Source extract is not ready");
  }
  const key = getSourceExtractStorageKey(sourceId);
  if (!key) throw new Error("Source has no extract artifact");
  const text = readExtractArtifact(env.DATA_DIR, key);
  if (!text) throw new Error("Extract artifact missing on disk");
  return { source, text };
}

export function previewIngest(
  env: Env,
  sourceId: string,
  chunkingPartial?: Partial<IngestChunking>,
): {
  sourceId: string;
  chunkCount: number;
  chunks: ChunkPreview[];
  chunking: IngestChunking;
} {
  const { text } = loadExtract(env, sourceId);
  const chunking = resolveChunking(chunkingPartial);
  const all = chunkText(text, chunking.maxChars, chunking.overlapChars);
  const chunks = all.slice(0, PREVIEW_LIMIT).map((t, index) => ({
    index,
    text: t.length > 400 ? `${t.slice(0, 397)}…` : t,
    charCount: t.length,
  }));
  return { sourceId, chunkCount: all.length, chunks, chunking };
}

function emitIngest(
  type: string,
  jobId: string,
  payload: Record<string, unknown>,
): void {
  broadcast("ingest", type, { jobId, ...payload }, jobId);
}

export async function commitIngest(
  env: Env,
  sourceId: string,
  chunkingPartial?: Partial<IngestChunking>,
): Promise<{ dataset: Dataset; chunkCount: number; jobId: string }> {
  const source = getSourceById(sourceId);
  if (!source) throw new Error("Source not found");
  const dataset = getDatasetById(source.datasetId);
  if (!dataset) throw new Error("Dataset not found");

  const job = createIngestJob(sourceId, dataset.id);
  emitIngest("ingest.job.queued", job.id, {
    datasetId: dataset.id,
    sourceId,
  });

  const now = new Date().toISOString();
  getDb()
    .prepare(`UPDATE datasets SET status = 'indexing', updated_at = ? WHERE id = ?`)
    .run(now, dataset.id);

  updateIngestJob(job.id, { state: "running" });
  emitIngest("ingest.job.progress", job.id, {
    datasetId: dataset.id,
    phase: "chunk",
  });

  try {
    const { text } = loadExtract(env, sourceId);
    const chunking = resolveChunking(chunkingPartial);
    const pieces = chunkText(text, chunking.maxChars, chunking.overlapChars);
    if (pieces.length === 0) throw new Error("No chunks produced from extract");

    const chunkRecords = pieces.map((t, index) => {
      const pageNumber =
        source.mime === "application/pdf" ? pageNumberFromChunkText(t) : undefined;
      return {
        id: `${sourceId}_${index}`,
        text: t,
        metadata: {
          datasetId: source.datasetId,
          sourceId,
          sourceKind: source.kind,
          sourceLabel: source.label,
          chunkIndex: index,
          ...(source.mime ? { sourceMime: source.mime } : {}),
          ...(pageNumber !== undefined ? { pageNumber } : {}),
        },
      };
    });

    emitIngest("ingest.job.progress", job.id, {
      datasetId: dataset.id,
      phase: "embed",
    });
    const embeddings = await embedTexts(env, pieces);

    emitIngest("ingest.job.progress", job.id, {
      datasetId: dataset.id,
      phase: "upsert",
    });
    if (getLatestIngestStateForSource(sourceId) === "done") {
      await deleteChunksBySourceId(
        env,
        dataset.vectorCollectionName,
        sourceId,
      );
    }
    await upsertChunks(env, dataset.vectorCollectionName, chunkRecords, embeddings);

    const doneAt = new Date().toISOString();
    await syncDatasetChunkCountFromChroma(env, dataset.id);
    getDb()
      .prepare(`UPDATE datasets SET status = 'ready', updated_at = ? WHERE id = ?`)
      .run(doneAt, dataset.id);

    updateIngestJob(job.id, {
      state: "done",
      statsChunks: pieces.length,
      errorMessage: null,
    });
    emitIngest("ingest.job.done", job.id, {
      datasetId: dataset.id,
      chunkCount: pieces.length,
    });

    const updated = getDatasetById(dataset.id)!;
    return { dataset: updated, chunkCount: pieces.length, jobId: job.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ingest failed";
    const failAt = new Date().toISOString();
    getDb()
      .prepare(`UPDATE datasets SET status = 'error', updated_at = ? WHERE id = ?`)
      .run(failAt, dataset.id);
    updateIngestJob(job.id, {
      state: "failed",
      errorMessage: message,
    });
    emitIngest("ingest.job.failed", job.id, {
      datasetId: dataset.id,
      message,
    });
    throw err;
  }
}