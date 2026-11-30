import type { Env } from "../env.js";
import { patchCompanion, getCompanion } from "../companion-store.js";
import { getDatasetById } from "../db/datasets.js";
import { getDb } from "../db/init.js";
import {
  getSourceExtractStorageKey,
  listSourcesByDataset,
} from "../db/sources.js";
import { deleteChromaCollection } from "../ingest/chroma-store.js";
import { deleteExtractArtifact } from "../lib/blobs.js";

export async function deleteDatasetById(env: Env, datasetId: string): Promise<boolean> {
  const dataset = getDatasetById(datasetId);
  if (!dataset) return false;

  const sources = listSourcesByDataset(datasetId);
  for (const source of sources) {
    const key = getSourceExtractStorageKey(source.id);
    if (key) deleteExtractArtifact(env.DATA_DIR, key);
  }

  try {
    await deleteChromaCollection(env, dataset.vectorCollectionName);
  } catch {
    /* Chroma may be down — still remove app copy */
  }

  getDb().prepare(`DELETE FROM datasets WHERE id = ?`).run(datasetId);

  const companion = getCompanion(env);
  if (companion.datasetIds.includes(datasetId)) {
    patchCompanion(env, { removeDatasetIds: [datasetId] });
  }

  return true;
}