import type { Env } from "../env.js";
import type { RagHit, SourceKind } from "@big-brain/shared";
import { getDatasetById } from "../db/datasets.js";
import { embedTexts } from "../ingest/embed.js";
import { queryCollection } from "../ingest/chroma-query.js";

const SNIPPET_CHARS = 320;

const RAG_SOURCE_KINDS = new Set<SourceKind>([
  "file",
  "url",
  "sqlite",
  "api",
  "feed",
  "git",
]);

function ragSourceKind(meta: Record<string, string | number>): RagHit["sourceKind"] {
  const raw = String(meta.sourceKind ?? "file");
  if (RAG_SOURCE_KINDS.has(raw as SourceKind)) {
    return raw as RagHit["sourceKind"];
  }
  return "file";
}

function toSnippet(text: string): string {
  const t = text.trim();
  if (t.length <= SNIPPET_CHARS) return t;
  return `${t.slice(0, SNIPPET_CHARS - 1)}…`;
}

import {
  applyFocusDatasetFilter,
  applyProductKnowledgeBias,
  boostHowToGuideHits,
} from "./rag-scope.js";
import type { RagRetrieveResult } from "./retrieve-result.js";

export async function retrieveRagHits(
  env: Env,
  query: string,
  datasetIds: string[],
  ragTopK: number,
  options?: { focusDatasetIds?: string[] },
): Promise<RagRetrieveResult> {
  if (!query.trim() || datasetIds.length === 0) {
    return { hits: [], errors: [] };
  }

  let queryEmbedding: number[] | undefined;
  try {
    [queryEmbedding] = await embedTexts(env, [query]);
  } catch (e) {
    return {
      hits: [],
      errors: [e instanceof Error ? e.message : "Query embedding failed"],
    };
  }
  if (!queryEmbedding) return { hits: [], errors: [] };

  const errors: string[] = [];
  const perDataset = ragTopK;
  const merged: RagHit[] = [];

  for (const datasetId of datasetIds) {
    const dataset = getDatasetById(datasetId);
    if (!dataset || dataset.status !== "ready" || dataset.chunkCount === 0) {
      continue;
    }
    try {
      const raw = await queryCollection(
        env,
        dataset.vectorCollectionName,
        queryEmbedding,
        Math.min(perDataset, dataset.chunkCount),
      );
      for (const hit of raw) {
        const meta = hit.metadata;
        merged.push({
          datasetId,
          datasetName: dataset.name,
          sourceId: String(meta.sourceId ?? ""),
          sourceLabel: String(meta.sourceLabel ?? "source"),
          sourceKind: ragSourceKind(meta),
          chunkIndex: Number(meta.chunkIndex ?? 0),
          snippet: toSnippet(hit.document),
          distance: hit.distance,
        });
      }
    } catch (e) {
      errors.push(
        `${dataset.name}: ${e instanceof Error ? e.message : "Chroma query failed"}`,
      );
    }
  }

  merged.sort((a, b) => a.distance - b.distance);
  const biased = applyProductKnowledgeBias(merged, query, ragTopK);
  const boosted = boostHowToGuideHits(biased, query, ragTopK);
  const hits = applyFocusDatasetFilter(
    boosted,
    query,
    ragTopK,
    options?.focusDatasetIds,
  );
  return { hits, errors };
}