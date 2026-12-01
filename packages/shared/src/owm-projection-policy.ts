import type { EcanAssuranceProfile, OwmCheckpoint, OwmProvenance } from "./ecan.js";

export const OWM_PROJECTION_BLOCK_MAX_CHARS = 6000;
export const OWM_PROJECTION_RECENT_TURNS = 18;
export const OWM_PROJECTION_ROLLUP_MIN_TURNS = 6;

export type EpisodicProjectionMode = "trusted" | "tentative" | "withheld";

const TENTATIVE_PREFIX =
  "[Tentative — verify against this turn's tools and retrieval]\n";

export function episodicProjectionMode(
  profile: EcanAssuranceProfile,
  provenance: OwmProvenance | undefined,
  episodicInBand: boolean | undefined,
): EpisodicProjectionMode {
  if (!provenance || provenance === "user" || provenance === "tool") {
    return "trusted";
  }
  if (provenance === "orchestrator") return "trusted";
  if (episodicInBand) return "trusted";
  if (profile === "high-assurance") return "withheld";
  if (profile === "standard") return "tentative";
  return "tentative";
}

export function formatEpisodicForProjection(
  profile: EcanAssuranceProfile,
  turnIndex: number,
  episodicSnapshot: string,
  provenance: OwmProvenance | undefined,
  episodicInBand: boolean | undefined,
): string | null {
  const mode = episodicProjectionMode(profile, provenance, episodicInBand);
  if (mode === "withheld") return null;
  const body = episodicSnapshot.trim();
  if (!body) return null;
  const prefix =
    mode === "tentative" ? TENTATIVE_PREFIX : "";
  return `• Turn ${turnIndex} summary:\n${prefix}${body}`;
}

export function rollupCheckpointSummaries(
  checkpoints: OwmCheckpoint[],
): string {
  const parts: string[] = [];
  for (const cp of checkpoints) {
    if (cp.episodicSnapshot?.trim()) {
      parts.push(`T${cp.turnIndex}: ${cp.episodicSnapshot.trim().slice(0, 220)}`);
    } else {
      parts.push(
        `T${cp.turnIndex}: user="${cp.lastUserMessage.slice(0, 80)}"`,
      );
    }
  }
  const joined = parts.join(" | ");
  return joined.length > 2400 ? `${joined.slice(0, 2399)}…` : joined;
}

export type OwmProjectionBuildOptions = {
  assuranceProfile: EcanAssuranceProfile;
  maxChars?: number;
  recentTurns?: number;
  rollupMinTurns?: number;
};

export type OwmProjectionRollupSlice = {
  fromTurnIndex: number;
  toTurnIndex: number;
  summaryText: string;
};

export type OwmProjectionBuildResult = {
  block: string;
  rollup?: OwmProjectionRollupSlice;
};

/** Build model-facing OWM history block (plain language). */
export function buildOwmProjectionBlock(
  checkpoints: OwmCheckpoint[],
  options: OwmProjectionBuildOptions,
): OwmProjectionBuildResult {
  const maxChars = options.maxChars ?? OWM_PROJECTION_BLOCK_MAX_CHARS;
  const recentTurns = options.recentTurns ?? OWM_PROJECTION_RECENT_TURNS;
  const rollupMin = options.rollupMinTurns ?? OWM_PROJECTION_ROLLUP_MIN_TURNS;

  if (checkpoints.length === 0) {
    return { block: `[Earlier turns in this conversation]\n(none yet)` };
  }

  const lines: string[] = [
    `[Earlier turns in this conversation — use only the facts below; do not invent details beyond this section.]`,
  ];

  const projectable = checkpoints.filter((cp) => {
    if (!cp.episodicSnapshot?.trim()) return true;
    const prov = cp.provenanceByField?.episodicSnapshot ?? cp.provenance;
    return (
      formatEpisodicForProjection(
        options.assuranceProfile,
        cp.turnIndex,
        cp.episodicSnapshot,
        prov,
        cp.episodicInBand,
      ) != null
    );
  });

  let head: OwmCheckpoint[] = projectable;
  let tail: OwmCheckpoint[] = [];
  let rollup: OwmProjectionRollupSlice | undefined;
  if (projectable.length > recentTurns + rollupMin) {
    const split = projectable.length - recentTurns;
    head = projectable.slice(0, split);
    tail = projectable.slice(split);
    const from = head[0]!.turnIndex;
    const to = head[head.length - 1]!.turnIndex;
    const summaryText = rollupCheckpointSummaries(head);
    rollup = { fromTurnIndex: from, toTurnIndex: to, summaryText };
    lines.push(`• Turns ${from}–${to} (rolled up):\n${summaryText}`);
  } else {
    tail = projectable;
  }

  for (const cp of tail) {
    if (cp.episodicSnapshot?.trim()) {
      const prov = cp.provenanceByField?.episodicSnapshot ?? cp.provenance;
      const line = formatEpisodicForProjection(
        options.assuranceProfile,
        cp.turnIndex,
        cp.episodicSnapshot,
        prov,
        cp.episodicInBand,
      );
      if (line) lines.push(line);
    } else {
      lines.push(
        `• Turn ${cp.turnIndex}: user="${cp.lastUserMessage.slice(0, 200)}"` +
          (cp.toolNamesUsed.length
            ? ` tools=[${cp.toolNamesUsed.join(", ")}]`
            : "") +
          (cp.competenceProgram
            ? ` intent=${cp.competenceProgram.intent}`
            : ""),
      );
    }
  }

  const block =
    lines.join("\n").length > maxChars
      ? `${lines.join("\n").slice(0, maxChars)}…`
      : lines.join("\n");
  return { block, rollup };
}