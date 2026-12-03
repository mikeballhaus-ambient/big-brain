import type { RagHit } from "@big-brain/shared";
import { formatRagGroundingBlock, formatRagMcpCoexistenceBlock } from "@big-brain/shared";
import { looksLikeProductHowToRequest } from "./rag-scope.js";

const HOW_TO_TURN_RULES =
  "The user asked for steps. Your reply body MUST be a numbered list only: lines starting with 1. 2. 3. … — one clear step per line, NO intro sentence and NO closing summary paragraph (this format rule applies only to step/checklist requests, not to general companion chat). " +
  "When they ask for the full or six-step PDF/file process, output exactly SIX lines numbered 1. through 6. in this order: " +
  "(1) Settings → Runtime — LLM ready (ingest needs embeddings). " +
  "(2) Grow → Acquire — pick or create a dataset; Files tab. " +
  "(3) Upload the file (e.g. .pdf) — wait until extract status is ready. " +
  "(4) Grow → Ingest — select source → preview chunks → Approve & ingest until job done. " +
  "(5) Agent → Knowledge — attach the dataset (additive). " +
  "(6) Chat — Knowledge accordion: retrieval on and dataset checked; ask your question. " +
  'Never say Acquire is optional for a new PDF. Do not invent steps like "refresh embeddings" or replace the six steps with a prose summary. ' +
  'Never say "Acquire → Attach" or ingest before acquire. Attaching a file to a dataset is not the same as attaching a dataset to the agent.';

export function buildRagSystemPrompt(
  baseSystem: string,
  hits: RagHit[],
  extraGroundingRules?: string,
  focusDatasetIds?: string[],
  activeDatasetNames?: string[],
  options?: {
    mcpToolsEnabled?: boolean;
    userQuery?: string;
    retrievalFailed?: boolean;
  },
): string {
  const ragActive =
    hits.length > 0 || (activeDatasetNames?.length ?? 0) > 0;
  const mcpCoexist =
    options?.mcpToolsEnabled && ragActive
      ? `\n\n${formatRagMcpCoexistenceBlock()}`
      : "";
  const activeLine =
    activeDatasetNames && activeDatasetNames.length > 0
      ? `Retrieval enabled this turn for: ${activeDatasetNames.join(", ")}.`
      : "";

  if (hits.length === 0) {
    if (!activeDatasetNames?.length) return baseSystem;
    return buildRagSystemPromptNoHits(baseSystem, activeDatasetNames, {
      mcpToolsEnabled: options?.mcpToolsEnabled,
      userQuery: options?.userQuery,
      retrievalFailed: options?.retrievalFailed,
    });
  }

  const blocks = hits
    .map(
      (h, i) =>
        `[${i + 1}] dataset="${h.datasetName}" source="${h.sourceLabel}" (${h.sourceKind})\n${h.snippet}`,
    )
    .join("\n\n");

  const prefix = activeLine ? `${activeLine}\n\n` : "";
  let prompt = `${baseSystem}\n\n${prefix}${formatRagGroundingBlock(hits, extraGroundingRules, focusDatasetIds, activeDatasetNames)}${mcpCoexist}\n\n--- Retrieved knowledge ---\n${blocks}\n---`;
  const q = options?.userQuery?.trim();
  if (q && looksLikeProductHowToRequest(q)) {
    prompt += `\n\n--- How-to format (mandatory this turn) ---\n${HOW_TO_TURN_RULES}`;
  }
  return prompt;
}

/** System prompt tail when RAG ran but no chunks matched (still show footer in UI). */
export function buildRagSystemPromptNoHits(
  baseSystem: string,
  activeDatasetNames: string[],
  options?: { mcpToolsEnabled?: boolean; userQuery?: string; retrievalFailed?: boolean },
): string {
  const mcpCoexist =
    options?.mcpToolsEnabled
      ? `\n\n${formatRagMcpCoexistenceBlock()}`
      : "";
  const activeLine =
    activeDatasetNames.length > 0
      ? `Retrieval enabled this turn for: ${activeDatasetNames.join(", ")}.`
      : "";
  const failNote = options?.retrievalFailed
    ? " Retrieval failed technically (embeddings or Chroma)."
    : " No excerpts matched the latest question.";
  let prompt = `${baseSystem}\n\n${activeLine}${failNote} Do not invent Acquire/Ingest UI paths, SQLite checks, or 'companion dataset attach' wording.${mcpCoexist}`;
  const q = options?.userQuery?.trim();
  if (q && looksLikeProductHowToRequest(q)) {
    prompt += `\n\n--- How-to format (mandatory this turn) ---\n${HOW_TO_TURN_RULES}`;
    if (options?.retrievalFailed) {
      prompt +=
        "\nBegin the reply with one short line: retrieval failed — check Settings → Runtime (LLM embeddings). Then output ONLY the numbered steps from the rules above (lines starting with 1. 2. 3. …). No other paragraphs.";
    } else {
      prompt +=
        "\nIf you have no excerpts, output ONLY the numbered steps from the rules above.";
    }
  }
  return prompt;
}