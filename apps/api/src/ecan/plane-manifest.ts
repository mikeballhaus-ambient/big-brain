import { randomUUID } from "node:crypto";
import type {
  CompetenceProgramDetail,
  CompetenceProgramSummary,
  EcanAssuranceProfile,
  EcanPlaneId,
  NcpBenchArm,
  NcpESlices,
  NcpETurnSummary,
  OwmCommitSummary,
  PlaneManifest,
} from "@big-brain/shared";

export function estimatePromptTokens(charCount: number): number {
  return Math.max(1, Math.ceil(charCount / 4));
}

export function estimateOutputTokens(charCount: number): number {
  return Math.max(0, Math.ceil(charCount / 4));
}

export function buildNcpETurnSummary(input: {
  promptChars: number;
  outputChars?: number;
  forwardPasses: number;
}): NcpETurnSummary {
  const estimatedPromptTokens = estimatePromptTokens(input.promptChars);
  const estimatedOutputTokens =
    input.outputChars !== undefined
      ? estimateOutputTokens(input.outputChars)
      : undefined;
  const forwardPasses = Math.max(1, input.forwardPasses);
  const energyProxy =
    estimatedPromptTokens * forwardPasses +
    (estimatedOutputTokens ?? 0) * forwardPasses;
  return {
    estimatedPromptTokens,
    estimatedOutputTokens,
    forwardPasses,
    energyProxy,
  };
}

/** Gross vs variable-slice ε given shared system+tools floor. */
export function buildNcpESlices(input: {
  actualPromptTokens: number;
  baselinePromptTokens: number;
  sharedFloorPromptTokens: number;
}): NcpESlices {
  const floor = Math.max(0, input.sharedFloorPromptTokens);
  const actual = Math.max(0, input.actualPromptTokens);
  const baseline = Math.max(0, input.baselinePromptTokens);
  const variableSliceActualTokens = Math.max(0, actual - floor);
  const variableSliceBaselineTokens = Math.max(0, baseline - floor);
  const grossEpsilon =
    baseline > 0 && baseline >= actual
      ? Math.min(1, Math.max(0, 1 - actual / baseline))
      : baseline > 0 && actual > baseline
        ? 0
        : null;
  const variableSliceEpsilon =
    variableSliceBaselineTokens > 0 &&
    variableSliceBaselineTokens >= variableSliceActualTokens
      ? Math.min(
          1,
          Math.max(
            0,
            1 - variableSliceActualTokens / variableSliceBaselineTokens,
          ),
        )
      : variableSliceBaselineTokens > 0 &&
          variableSliceActualTokens > variableSliceBaselineTokens
        ? 0
        : null;
  return {
    sharedFloorPromptTokens: floor,
    variableSliceActualTokens,
    variableSliceBaselineTokens,
    grossEpsilon,
    variableSliceEpsilon,
  };
}

export function buildPlaneManifest(input: {
  sessionId?: string;
  assuranceProfile: EcanAssuranceProfile;
  planesActive: EcanPlaneId[];
  estimatedPromptChars: number;
  ragHitCount: number;
  toolCallsAllowed: number;
  toolCallsBlocked: number;
  spawnBlocked: boolean;
  toolRoundCount?: number;
  competenceProgram?: CompetenceProgramSummary;
  competenceProgramDetail?: CompetenceProgramDetail;
  owmCommit?: OwmCommitSummary;
  p3ViaMcp?: boolean;
  ncpE?: NcpETurnSummary;
  ncpBenchArm?: NcpBenchArm;
  promptMessageCount?: number;
  promptProjection?: "owm" | "full_history";
  counterfactualPromptTokens?: number;
  estimatedPromptTokensOverride?: number;
  ncpESlices?: NcpESlices;
  llmJudgePriorTurn?: PlaneManifest["llmJudgePriorTurn"];
}): PlaneManifest {
  const estimatedPromptTokens =
    input.estimatedPromptTokensOverride ??
    estimatePromptTokens(input.estimatedPromptChars);
  return {
    framework: "ECAN",
    specVersion: "1.1",
    turnId: randomUUID(),
    sessionId: input.sessionId,
    planesActive: input.planesActive,
    ccpPhases: ["compile", "audit", "execute", "render", "audit", "commit"],
    p4: {
      assuranceProfile: input.assuranceProfile,
      toolCallsAllowed: input.toolCallsAllowed,
      toolCallsBlocked: input.toolCallsBlocked,
      spawnPrimitivesBlocked:
        input.spawnBlocked || input.assuranceProfile !== "baseline"
          ? true
          : undefined,
    },
    estimatedPromptTokens,
    ragHitCount: input.ragHitCount,
    toolRoundCount: input.toolRoundCount,
    competenceProgram: input.competenceProgram,
    competenceProgramDetail: input.competenceProgramDetail,
    owmCommit: input.owmCommit,
    p3ViaMcp: input.p3ViaMcp,
    ncpE: input.ncpE,
    ncpESlices: input.ncpESlices,
    ncpBenchArm: input.ncpBenchArm,
    promptMessageCount: input.promptMessageCount,
    promptProjection: input.promptProjection,
    counterfactualPromptTokens: input.counterfactualPromptTokens,
    llmJudgePriorTurn: input.llmJudgePriorTurn,
  };
}

export function planesForTurn(opts: {
  ragUsed: boolean;
  toolsUsed: boolean;
  owmUsed: boolean;
  ecanEnabled: boolean;
}): EcanPlaneId[] {
  const planes: EcanPlaneId[] = ["P0"];
  if (opts.ragUsed) planes.push("P1");
  if (opts.toolsUsed) planes.push("P2");
  if (opts.owmUsed) planes.push("P3");
  if (opts.ecanEnabled) planes.push("P4");
  return planes;
}