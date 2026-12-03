import type { RagHit } from "./schemas.js";
import {
  COMPANION_GLOBAL_BASE_PROMPT,
  COMPANION_GLOBAL_BASE_PROMPT_NO_RAG,
  COMPANION_GLOBAL_BASE_RAG_SCOPE,
  COMPANION_GLOBAL_BASE_TOOLS_ONLY_SCOPE,
  STANDARD_VOICE_DESCRIPTION,
  STANDARD_VOICE_DESCRIPTION_NO_RAG_TAIL,
  STANDARD_VOICE_DESCRIPTION_RAG_ADDENDUM,
} from "./voice-defaults.js";

/**
 * Companion voice — runtime prompts and SFT alignment.
 * LoRA teaches habits; these strings define the target behavior at inference + training time.
 */

export {
  COMPANION_GLOBAL_BASE_PROMPT,
  COMPANION_GLOBAL_BASE_PROMPT_NO_RAG,
  STANDARD_VOICE_DESCRIPTION,
} from "./voice-defaults.js";

/** Neutral tone text — lives on the Standard voice `description`, not on agent base instructions. */
export const COMPANION_DEFAULT_SYSTEM_PROMPT = STANDARD_VOICE_DESCRIPTION;

/** Core rules whenever RAG hits exist — mirrors `buildRagSystemPrompt` in the API. */
export const COMPANION_RAG_GROUNDING_RULES = [
  "You are a companion: answer as completely as the excerpts and the question warrant—do not artificially shorten explanations.",
  "Use the retrieved excerpts when they help answer the question.",
  "When the user asks how to use Big Brain, wants steps, or asks to acquire/ingest/upload/index a file or PDF, the main answer MUST be a numbered checklist (one action per step) with UI paths (Grow → Acquire, Grow → Ingest, Agent → Knowledge, Chat → Knowledge); use checklist steps from excerpts when present—do not substitute a vague summary for the full step list.",
  "Do not apply Git snapshot limits (GIT_SNAPSHOT_MAX_BYTES, path prefix, --max-bytes) to PDF or Files upload; those apply only to Acquire → Git.",
  "Weave facts into your reply in your own words; do not paste long quotes or read aloud citation blocks.",
  "You may mention where an idea came from in passing (e.g. a doc name) when it helps the user trust the answer—skip mechanical citations unless they ask.",
  "If the excerpts do not support an answer, say clearly what is missing and what would help—do not invent facts.",
  "Stay consistent with the conversation so far.",
  "Do not mention Acquire, uploading files, or how knowledge is indexed unless the user is explicitly asking how the application works.",
] as const;

const RAG_GROUNDING_RULE_GIT =
  "Source labels like owner/repo@branch (kind git) are indexed text snapshots from Acquire—not live GitHub or the internet; when those excerpts appear, you may answer from that repo content.";

const RAG_GROUNDING_RULE_FOCUS =
  "When excerpts are from your configured focus datasets, stay within those sources—do not invent details outside them.";

const RAG_GROUNDING_RULE_FOCUS_GAP =
  "If focus-dataset excerpts do not cover the question, say what is missing. Do not suggest ingest or Acquire unless the user asks how the app works.";

const RAG_GROUNDING_RULE_ACTIVE_SCOPE =
  "Excerpts below are live retrieval for this turn—not setup instructions. The user already enabled those datasets for this chat.";

const RAG_GROUNDING_RULE_ACCESS_QUESTIONS =
  'If the user asks what document retrieval, RAG, or knowledge you have access to, name the enabled datasets for this turn and what the excerpts cover. Do not tell them to attach, ingest, or "add" datasets that are already enabled or already represented in the excerpts.';

/** Grounding instructions for RAG turns; optional `hits` / `focusDatasetIds` tune rules. */
export function formatRagGroundingBlock(
  hits?: RagHit[],
  extraRules?: string,
  focusDatasetIds?: string[],
  activeDatasetNames?: string[],
): string {
  const rules: string[] = [...COMPANION_RAG_GROUNDING_RULES];
  const focusSet = new Set(focusDatasetIds ?? []);
  const hasFocusHits =
    focusSet.size > 0 && (hits?.some((h) => focusSet.has(h.datasetId)) ?? false);
  const hasHits = (hits?.length ?? 0) > 0;
  const hasActiveList = (activeDatasetNames?.length ?? 0) > 0;
  if (hits?.some((h) => h.sourceKind === "git")) {
    rules.splice(3, 0, RAG_GROUNDING_RULE_GIT);
  }
  if (hasHits && hasActiveList) {
    rules.push(RAG_GROUNDING_RULE_ACTIVE_SCOPE, RAG_GROUNDING_RULE_ACCESS_QUESTIONS);
  }
  if (hasFocusHits) {
    rules.push(RAG_GROUNDING_RULE_FOCUS, RAG_GROUNDING_RULE_FOCUS_GAP);
  }
  let block = rules.join(" ");
  const extra = extraRules?.trim();
  if (extra) {
    block += `\n\nAgent-specific RAG rules:\n${extra}`;
  }
  return block;
}

/**
 * System prompt for a trained voice: shared companion rules plus this voice's description.
 * Used at Prepare (snapshot), dataset generation, and when the voice is activated in chat.
 */
export const VOICE_PERSONALITY_PROMPT_MARKER =
  "\n\nVoice and personality (follow consistently):\n";

export function buildVoiceSystemPrompt(
  baseSystemPrompt: string | undefined,
  voiceDescription: string | undefined,
): string {
  const base = baseSystemPrompt?.trim() || COMPANION_GLOBAL_BASE_PROMPT;
  const desc = voiceDescription?.trim();
  if (!desc) return base;
  return `${base}${VOICE_PERSONALITY_PROMPT_MARKER}${desc}`;
}

/**
 * Remove retrieval/RAG scope from a merged chat system prompt (base + optional voice block).
 * Used when the chat tab has retrieval off for the turn.
 */
export function omitRetrievalKnowledgeFromSystemPrompt(systemPrompt: string): string {
  const { base, personality } = extractVoicePersonalityBlock(systemPrompt);
  let nextBase = base.trim();
  if (nextBase === COMPANION_GLOBAL_BASE_PROMPT.trim()) {
    nextBase = COMPANION_GLOBAL_BASE_PROMPT_NO_RAG;
  } else if (nextBase.includes(COMPANION_GLOBAL_BASE_RAG_SCOPE.trim())) {
    nextBase = nextBase.replace(
      COMPANION_GLOBAL_BASE_RAG_SCOPE,
      COMPANION_GLOBAL_BASE_TOOLS_ONLY_SCOPE,
    );
  } else {
    nextBase = scrubResidualRetrievalPhrases(nextBase);
  }
  let nextPersonality = personality;
  if (nextPersonality) {
    if (nextPersonality.includes(STANDARD_VOICE_DESCRIPTION_RAG_ADDENDUM.trim())) {
      nextPersonality = nextPersonality.replace(
        STANDARD_VOICE_DESCRIPTION_RAG_ADDENDUM,
        STANDARD_VOICE_DESCRIPTION_NO_RAG_TAIL,
      );
    } else {
      nextPersonality = scrubResidualRetrievalPhrases(nextPersonality);
    }
  }
  return buildVoiceSystemPrompt(nextBase, nextPersonality ?? undefined);
}

function scrubResidualRetrievalPhrases(text: string): string {
  return text
    .replace(/Use retrieved knowledge[^.]*\./gi, "")
    .replace(/Use attached knowledge[^.]*\./gi, "")
    .replace(/\(e\.g\. related excerpts, next steps\)/gi, "")
    .replace(/\brelated excerpts\b/gi, "")
    .replace(/\bretrieved excerpts\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Rules when MCP tools are enabled for a chat turn. */
export const COMPANION_MCP_TOOL_RULES = [
  "MCP tools are live connectors (Tools & MCP settings)—not knowledge datasets and not attached via Acquire or Ingest.",
  "You MUST invoke tools through tool_calls when the user needs live results; never claim you used a tool without a successful call.",
  "For current date or time, say you do not have a live clock tool unless a listed tool provides it; do not invent timestamps.",
  "Filesystem (read-only data): inspect paths under the app's data folder to explain layout, missing files, or next steps (Acquire, ingest, attach datasets). Do not claim you created or edited files. For durable answers from documents, prefer RAG datasets over listing raw files.",
  "SQLite (app database): use read-only queries (SELECT) to report datasets, sources, and job state unless the user explicitly asks for a write. Do not expose raw credential values from stored config.",
  "Fetch (web URL): fetch specific public HTTPS pages the user names for one-off reading; this is not indexed knowledge—suggest Acquire or URL ingest when they want lasting RAG. Do not use fetch for private/metadata hosts.",
  "If the user asks what tools you have, whether MCP works, or to use a named tool, answer using the tool list below—do not say chat has no tools.",
  "Use retrieved knowledge for corpus and product-guide questions; use MCP for live data and other tool-backed actions.",
  "Do not invent tool output; summarize only what tool results return.",
] as const;

/** MCP tool rules when chat retrieval is off (no RAG/dataset retrieval wording). */
export const COMPANION_MCP_TOOL_RULES_NO_RAG = [
  "MCP tools are live connectors (Tools & MCP settings)—not attached via Acquire or Ingest.",
  "You MUST invoke tools through tool_calls when the user needs live results; never claim you used a tool without a successful call.",
  "For current date or time, say you do not have a live clock tool unless a listed tool provides it; do not invent timestamps.",
  "Filesystem (read-only data): inspect paths under the app's data folder to explain layout, missing files, or next steps. Do not claim you created or edited files.",
  "SQLite (app database): use read-only queries (SELECT) to report datasets, sources, and job state unless the user explicitly asks for a write. Do not expose raw credential values from stored config.",
  "Fetch (web URL): fetch specific public HTTPS pages the user names for one-off reading. Do not use fetch for private/metadata hosts.",
  "If the user asks what tools you have, whether MCP works, or to use a named tool, answer using the tool list below—do not say chat has no tools.",
  "Do not invent tool output; summarize only what tool results return.",
] as const;

export const COMPANION_RAG_MCP_COEXISTENCE_RULES = [
  "MCP tools for this turn are defined in the MCP section of the system prompt, not in retrieved excerpts.",
  "If an excerpt mentions attaching tools via Acquire, Runtime, companion datasets, or ingest, ignore that for MCP—the user already enabled MCP servers for this chat when tools are listed.",
  "Do not tell the user to attach MCP tools via datasets; they are already available when listed under MCP tools enabled.",
] as const;

export type McpToolPromptLine = {
  openAiName: string;
  description?: string;
};

export function formatRagMcpCoexistenceBlock(): string {
  return `RAG + MCP:\n${COMPANION_RAG_MCP_COEXISTENCE_RULES.join(" ")}`;
}

export type McpToolsSystemBlockOptions = {
  /** Chat tab id — required for Session todos MCP (`todo_*` tools). */
  chatTabSessionId?: string;
  /** When false, omit rules that refer to retrieved knowledge or RAG datasets. */
  retrievalActive?: boolean;
  /**
   * When true (default), do not repeat tool name/description lines in system text—
   * schemas are sent on `POST /chat/completions` as `tools` (vLLM inlines them in the prompt).
   */
  toolsProvidedInRequest?: boolean;
  /**
   * When true (ECAN OWM projection), emit a short rules block instead of the full
   * per-connector catalog — schemas remain on the request `tools` array.
   */
  compact?: boolean;
};

const MCP_COMPACT_RULES = [
  "Use tool_calls for live results; never claim a tool ran without a successful call.",
  "Do not invent tool output; summarize only returned results.",
  "If asked what tools you have, answer from the request tool list—do not say chat has no tools.",
] as const;

/** Behavioral MCP rules scoped to servers enabled this turn (not the full default catalog). */
export function mcpToolRulesForServers(
  serverNames: string[],
  retrievalActive?: boolean,
): string[] {
  const blob = serverNames.join(" ").toLowerCase();
  const useRagCorpusRule = retrievalActive !== false;
  const pool = useRagCorpusRule
    ? COMPANION_MCP_TOOL_RULES
    : COMPANION_MCP_TOOL_RULES_NO_RAG;
  const pick = (idx: number) => pool[idx]!;
  const out: string[] = [pick(0), pick(1), pick(2)];
  if (/filesystem/i.test(blob)) out.push(pick(3));
  if (/sqlite/i.test(blob)) out.push(pick(4));
  if (/fetch|web url/i.test(blob)) out.push(pick(5));
  out.push(pick(6));
  if (useRagCorpusRule) out.push(pick(7));
  out.push(pick(useRagCorpusRule ? 8 : 7));
  return out;
}

export function formatMcpToolsSystemBlock(
  serverNames: string[],
  toolLines?: McpToolPromptLine[],
  options?: McpToolsSystemBlockOptions,
): string {
  if (serverNames.length === 0) return "";
  const list = serverNames.join(", ");
  const rules = options?.compact
    ? MCP_COMPACT_RULES.join(" ")
    : mcpToolRulesForServers(serverNames, options?.retrievalActive).join(" ");
  let block = `\n\n--- MCP tools enabled (${list}) ---\n${rules}`;
  const includeToolCatalog = options?.toolsProvidedInRequest === false;
  if (includeToolCatalog && toolLines && toolLines.length > 0) {
    const names = toolLines
      .map((t) => {
        const desc = t.description?.trim();
        return desc ? `${t.openAiName}: ${desc}` : t.openAiName;
      })
      .join("\n");
    block += `\n\nCallable tools this turn (use exact names in tool_calls):\n${names}`;
  }
  if (serverNames.some((n) => /session todos/i.test(n))) {
    const sid = options?.chatTabSessionId?.trim();
    block += sid
      ? `\n\nSession todos: chat tab sessionId (use exactly in every todo_* tool call): ${sid}. todo_list → todo_add / todo_set_status / todo_remove (cancelAllOpen clears open items).`
      : "\n\nSession todos: todo_list → todo_add / todo_set_status / todo_remove (cancelAllOpen clears open items).";
  }
  block += "\n---";
  return block;
}

/** Strip the voice-description block added by `buildVoiceSystemPrompt`. */
export function stripVoicePersonalityBlock(systemPrompt: string): string {
  const idx = systemPrompt.indexOf(VOICE_PERSONALITY_PROMPT_MARKER);
  if (idx >= 0) return systemPrompt.slice(0, idx).trim();
  return systemPrompt.trim();
}

/** Split a merged prompt into base instructions and personality text (if present). */
export function extractVoicePersonalityBlock(systemPrompt: string): {
  base: string;
  personality: string | null;
} {
  const idx = systemPrompt.indexOf(VOICE_PERSONALITY_PROMPT_MARKER);
  if (idx < 0) {
    return { base: systemPrompt.trim(), personality: null };
  }
  const base = systemPrompt.slice(0, idx).trim();
  const personality = systemPrompt
    .slice(idx + VOICE_PERSONALITY_PROMPT_MARKER.length)
    .trim();
  return { base, personality: personality || null };
}