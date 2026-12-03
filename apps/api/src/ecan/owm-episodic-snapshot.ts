import type { ChatToolActivityItem } from "@big-brain/shared";
import {
  chooseOwmMemoryBody,
  ECAN_EPISODIC_SNAPSHOT_MAX_CHARS,
  episodicImpliesToolUse,
  reconcileMemoryBodyWithToolNames,
  splitAssistantEpisodicSnapshot,
} from "@big-brain/shared";

export { ECAN_EPISODIC_SNAPSHOT_MAX_CHARS };

export type EpisodicSnapshotInput = {
  lastUser: string;
  assistantText: string;
  toolActivity?: ChatToolActivityItem[];
  ragHitCount: number;
  p4BlockedCount: number;
  owmBlockReason?: string;
};

export type EpisodicSnapshotResult = {
  publicText: string;
  text: string;
  provenance: "model_hypothesis" | "orchestrator";
  fromInBandCommit: boolean;
};

function clip(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export function buildOrchestratorEpisodicFallback(
  input: EpisodicSnapshotInput,
): string {
  const lines: string[] = [];
  lines.push(`User: ${clip(input.lastUser, 220)}`);
  const assistant = input.assistantText.trim();
  if (assistant) {
    lines.push(`Reply gist: ${clip(assistant, 280)}`);
  }
  const tools = input.toolActivity ?? [];
  const okTools = tools.filter((t) => t.ok);
  const failed = tools.filter((t) => !t.ok);
  if (okTools.length > 0) {
    const names = [...new Set(okTools.map((t) => t.toolName))];
    lines.push(`Tools OK: ${names.join(", ")}.`);
  }
  if (failed.length > 0) {
    lines.push(`Tool failures: ${failed.map((t) => t.toolName).join(", ")}.`);
  }
  if (input.ragHitCount > 0) {
    lines.push(`RAG: ${input.ragHitCount} chunk(s).`);
  }
  if (input.p4BlockedCount > 0) {
    lines.push(`Policy blocked ${input.p4BlockedCount} tool call(s).`);
  }
  if (input.owmBlockReason) {
    lines.push(`Turn memory not saved: ${clip(input.owmBlockReason, 160)}`);
  }
  if (okTools.length === 0 && (input.toolActivity ?? []).length === 0) {
    lines.push("Tools: none.");
  }
  lines.push(
    "Large tool JSON lives in neural-memory ledger (memory_ledger_get); see OWM hints on next turn.",
  );
  return clip(lines.join("\n"), ECAN_EPISODIC_SNAPSHOT_MAX_CHARS);
}

function hostOkToolNames(
  toolActivity?: ChatToolActivityItem[],
): string[] {
  return [
    ...new Set(
      (toolActivity ?? []).filter((t) => t.ok).map((t) => t.toolName),
    ),
  ];
}

const MIN_MODEL_SNAPSHOT_CHARS = 24;

/**
 * P3 episodic from the same turn: in-band block, else full public assistant for OWM.
 */
export function resolveEpisodicSnapshotFromTurn(
  rawAssistantText: string,
  input: EpisodicSnapshotInput,
): EpisodicSnapshotResult {
  const split = splitAssistantEpisodicSnapshot(rawAssistantText);
  const publicText = split.publicText || rawAssistantText.trim();

  const snap = split.episodicSnapshot?.trim() ?? "";
  const hostTools = hostOkToolNames(input.toolActivity);
  if (split.foundInBand && snap.length >= MIN_MODEL_SNAPSHOT_CHARS) {
    const falseToolClaim =
      episodicImpliesToolUse(snap) && hostTools.length === 0;
    let stored = falseToolClaim
      ? reconcileMemoryBodyWithToolNames(snap, hostTools)
      : (chooseOwmMemoryBody(snap, publicText) ?? snap);
    return {
      publicText,
      text: clip(stored, ECAN_EPISODIC_SNAPSHOT_MAX_CHARS),
      provenance: falseToolClaim ? "orchestrator" : "model_hypothesis",
      fromInBandCommit: !falseToolClaim,
    };
  }

  if (publicText.length > 0) {
    const compact = buildOrchestratorEpisodicFallback({
      ...input,
      assistantText: publicText,
    });
    const stored =
      chooseOwmMemoryBody(compact, publicText) ?? compact;
    return {
      publicText,
      text: clip(stored, ECAN_EPISODIC_SNAPSHOT_MAX_CHARS),
      provenance: "orchestrator",
      fromInBandCommit: false,
    };
  }

  return {
    publicText: "",
    text: buildOrchestratorEpisodicFallback({
      ...input,
      assistantText: publicText,
    }),
    provenance: "orchestrator",
    fromInBandCommit: false,
  };
}