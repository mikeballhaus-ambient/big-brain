import type { ChatToolActivityItem } from "@big-brain/shared";
import {
  ECAN_EPISODIC_SNAPSHOT_MAX_CHARS,
  OWM_EPISODIC_FULL_ASSISTANT_MAX_CHARS,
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
  lines.push(`User asked: ${clip(input.lastUser, 300)}`);
  const assistant = input.assistantText.trim();
  if (assistant) {
    lines.push(`Assistant: ${clip(assistant, 500)}`);
  }
  if (input.ragHitCount > 0) {
    lines.push(`RAG: ${input.ragHitCount} chunk(s) used.`);
  }
  const failed = (input.toolActivity ?? []).filter((t) => !t.ok);
  if (failed.length > 0) {
    lines.push(
      `Tool failures: ${failed.map((t) => t.toolName).join(", ")}.`,
    );
  }
  if (input.p4BlockedCount > 0) {
    lines.push(
      `Security policy blocked ${input.p4BlockedCount} tool call(s) this turn.`,
    );
  }
  if (input.owmBlockReason) {
    lines.push(
      `Turn memory not saved: ${clip(input.owmBlockReason, 200)}`,
    );
  }
  return clip(lines.join(" "), ECAN_EPISODIC_SNAPSHOT_MAX_CHARS);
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
  if (split.foundInBand && snap.length >= MIN_MODEL_SNAPSHOT_CHARS) {
    return {
      publicText,
      text: clip(snap, ECAN_EPISODIC_SNAPSHOT_MAX_CHARS),
      provenance: "model_hypothesis",
      fromInBandCommit: true,
    };
  }

  if (publicText.length > 0) {
    return {
      publicText,
      text: clip(publicText, OWM_EPISODIC_FULL_ASSISTANT_MAX_CHARS),
      provenance: "model_hypothesis",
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