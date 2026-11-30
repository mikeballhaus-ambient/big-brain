import type { RagHit } from "@big-brain/shared";

/** Product / ops questions — skip focus-dataset narrowing; prefer guide corpora over fiction. */
const PRODUCT_OR_OPS_QUERY =
  /\b(ingest|acquire|pdf|upload|document|file|dataset|datasets|rag|runtime|llm|vite|chroma|docker|troubleshoot|fixture|grow\/|agent page|companion|mcp|attach|attached|source|sources|big brain|knowledge brain|personality|settings|grow the brain|step by step|step-by-step|process)\b/i;

const HOW_TO_STEP_QUERY =
  /\b(step by step|step-by-step|steps?|checklist|how do i|how to|walk me through|six step|full six|complete full|numbered|give me\b.*\b(process|steps?))\b/i;

export function looksLikeAppConfigurationQuestion(query: string): boolean {
  return PRODUCT_OR_OPS_QUERY.test(query);
}

export function looksLikeProductHowToRequest(query: string): boolean {
  const q = query.trim();
  if (!q) return false;
  if (/\b(six\s*step|full\s+six|complete\s+full)\b/i.test(q)) return true;
  if (HOW_TO_STEP_QUERY.test(q) && looksLikeAppConfigurationQuestion(q)) {
    return true;
  }
  return (
    HOW_TO_STEP_QUERY.test(q) &&
    /\b(pdf|file|brain|ingest|acquire|knowledge)\b/i.test(q)
  );
}

const HOW_TO_CHECKLIST_MARKER =
  /FIXTURE-GUIDE-PDF-STEPS|numbered list when the user asks how to acquire|Checklist — add a file|1\.\s+\*\*Settings → Runtime\*\*/i;

/** Prefer canonical step checklist chunks for product how-to questions. */
export function boostHowToGuideHits(
  merged: RagHit[],
  query: string,
  ragTopK: number,
): RagHit[] {
  if (!looksLikeProductHowToRequest(query)) {
    return merged.slice(0, ragTopK);
  }
  let pinned = merged.filter((h) => HOW_TO_CHECKLIST_MARKER.test(h.snippet));
  if (pinned.length === 0) {
    pinned = merged.filter((h) =>
      /acquire-sources|FIXTURE-GUIDE-PDF/i.test(h.sourceLabel),
    );
  }
  if (pinned.length === 0) {
    return merged.slice(0, ragTopK);
  }
  const pinnedIds = new Set(pinned.map((h) => `${h.sourceId}:${h.chunkIndex}`));
  const rest = merged.filter(
    (h) => !pinnedIds.has(`${h.sourceId}:${h.chunkIndex}`),
  );
  return [...pinned, ...rest].slice(0, ragTopK);
}

/** Drop fiction hits when guide/troubleshooting chunks exist for product-style questions. */
export function applyProductKnowledgeBias(
  merged: RagHit[],
  query: string,
  ragTopK: number,
): RagHit[] {
  if (!PRODUCT_OR_OPS_QUERY.test(query)) {
    return merged.slice(0, ragTopK);
  }
  const product = merged.filter((h) => /guide|troubleshoot/i.test(h.datasetName));
  if (product.length > 0) {
    return product.slice(0, ragTopK);
  }
  return merged.slice(0, ragTopK);
}

/**
 * When `focusDatasetIds` is set, general chat prefers chunks from those datasets
 * if any matched (avoids mixing unrelated attached corpora).
 */
export function applyFocusDatasetFilter(
  merged: RagHit[],
  query: string,
  ragTopK: number,
  focusDatasetIds: string[] | undefined,
): RagHit[] {
  const focus = focusDatasetIds?.filter(Boolean) ?? [];
  if (focus.length === 0) return merged.slice(0, ragTopK);
  if (looksLikeAppConfigurationQuestion(query)) {
    return merged.slice(0, ragTopK);
  }
  const focusSet = new Set(focus);
  const focused = merged.filter((h) => focusSet.has(h.datasetId));
  const hasOther = merged.some((h) => !focusSet.has(h.datasetId));
  if (focused.length > 0 && hasOther) {
    return focused.slice(0, ragTopK);
  }
  return merged.slice(0, ragTopK);
}