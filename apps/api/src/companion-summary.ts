import type { CompanionSummary } from "@big-brain/shared";
import type { Env } from "./env.js";
import { getDatasetById } from "./db/datasets.js";
import { getCompanion } from "./companion-store.js";

export function getCompanionSummary(env: Env): CompanionSummary {
  const companion = getCompanion(env);
  const datasets = companion.datasetIds
    .map((id) => getDatasetById(id))
    .filter((d): d is NonNullable<typeof d> => !!d)
    .map((d) => ({
      id: d.id,
      name: d.name,
      chunkCount: d.chunkCount,
      status: d.status,
    }));

  const totalChunks = datasets.reduce((sum, d) => sum + d.chunkCount, 0);

  return {
    companion,
    datasets,
    totalChunks,
  };
}