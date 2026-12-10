import type { Env } from "../env.js";
import type {
  CompetenceProgram,
  CompetenceProgramSummary,
  PlaneManifest,
} from "@big-brain/shared";
import {
  auditRagDatasetIds,
  auditToolCall,
  ecanAssurancePolicy,
  ecanAssuranceProfile,
  isEcanReferenceEnabled,
} from "./p4-audit.js";
import {
  auditMcpToolArguments,
  getEffectiveMcpToolArgPolicy,
} from "./mcp-tool-arg-audit.js";
import {
  buildNcpETurnSummary,
  buildPlaneManifest,
  estimatePromptTokens,
  planesForTurn,
} from "./plane-manifest.js";
import { commitOwmCheckpoint } from "./owm-store.js";
import { recordEcanTurnMetrics } from "./turn-metrics-store.js";
import { getLatestLlmJudgeForSession } from "./llm-judge-store.js";
import { resolveBbOwmContext } from "./bb-owm-session-scope.js";
import { syncBbOwmTodosFromHost } from "./bb-owm-todo-sync.js";
import { peekNextOwmTurnIndex } from "./owm-store.js";

function competenceProgramDetailFrom(
  program?: CompetenceProgram,
): import("@big-brain/shared").CompetenceProgramDetail | undefined {
  if (!program) return undefined;
  return {
    intent: program.intent,
    compiler: program.compiler,
    retrieve: program.retrieve,
    tools: program.tools,
    memory: program.memory,
  };
}

function usesNeuralMemoryMcp(toolNamesUsed: string[]): boolean {
  return toolNamesUsed.some((n) => /^memory_/i.test(n));
}

export function ecanSessionIdForRequest(
  env: Env,
  requested?: string,
): string | undefined {
  if (!isEcanReferenceEnabled(env)) return requested;
  return requested;
}

export function finalizeEcanTurn(input: {
  env: Env;
  ecanEnabled?: boolean;
  sessionId: string | undefined;
  ncpBenchArm?: import("@big-brain/shared").NcpBenchArm;
  promptProjection?: "owm" | "full_history";
  promptMessageCount?: number;
  lastUser: string;
  ragDatasetIds: string[];
  companionDatasetIds: string[];
  ragHitCount: number;
  toolsUsed: boolean;
  promptCharEstimate: number;
  outputCharEstimate?: number;
  toolCallsAllowed: number;
  p4BlockedCount: number;
  spawnBlocked: boolean;
  toolRoundCount: number;
  toolNamesUsed: string[];
  competenceProgram?: CompetenceProgramSummary;
  competenceProgramFull?: CompetenceProgram;
  compiler?: "orchestrator" | "p0";
  p0CompilePass?: boolean;
  counterfactualPromptTokens?: number;
  /** When set, replaces first-pass char heuristic (includes tool-loop prefill sum). */
  estimatedPromptTokens?: number;
  ncpESlices?: import("@big-brain/shared").NcpESlices;
  episodicSnapshot?: string;
  episodicSnapshotProvenance?: import("@big-brain/shared").OwmProvenance;
  episodicInBand?: boolean;
  assistantPublicText?: string;
}): { planeManifest?: PlaneManifest; ecanSessionId?: string } {
  const ecanOn =
    input.ecanEnabled !== undefined
      ? input.ecanEnabled
      : isEcanReferenceEnabled(input.env);
  if (!input.sessionId) {
    return {};
  }
  if (!ecanOn) {
    const assuranceProfile = ecanAssuranceProfile(input.env);
    const ragUsed = input.ragHitCount > 0 || input.ragDatasetIds.length > 0;
    const planes = planesForTurn({
      ragUsed,
      toolsUsed: input.toolsUsed,
      owmUsed: false,
      ecanEnabled: false,
    });
    const forwardPasses =
      1 + (input.p0CompilePass ? 1 : 0) + Math.max(0, input.toolRoundCount);
    const ncpE = buildNcpETurnSummary({
      promptChars: input.promptCharEstimate,
      outputChars: input.outputCharEstimate,
      forwardPasses,
    });
    const planeManifest = buildPlaneManifest({
      sessionId: input.sessionId,
      assuranceProfile: "baseline",
      planesActive: planes,
      estimatedPromptChars: input.promptCharEstimate,
      ragHitCount: input.ragHitCount,
      toolCallsAllowed: input.toolCallsAllowed,
      toolCallsBlocked: input.p4BlockedCount,
      spawnBlocked: input.spawnBlocked,
      toolRoundCount: input.toolRoundCount,
      ncpE,
      ncpBenchArm: input.ncpBenchArm,
      promptMessageCount: input.promptMessageCount,
      promptProjection: input.promptProjection ?? "full_history",
      counterfactualPromptTokens: input.counterfactualPromptTokens,
      ncpESlices: input.ncpESlices,
    });
    return { planeManifest, ecanSessionId: input.sessionId };
  }

  const assuranceProfile = ecanAssuranceProfile(input.env);
  const owmCtx = resolveBbOwmContext(input.sessionId);
  const ragUsed = input.ragHitCount > 0 || input.ragDatasetIds.length > 0;
  const planes = planesForTurn({
    ragUsed,
    toolsUsed: input.toolsUsed,
    owmUsed: true,
    ecanEnabled: true,
  });

  const forwardPasses =
    1 +
    (input.p0CompilePass ? 1 : 0) +
    Math.max(0, input.toolRoundCount);

  const effectivePromptTokens =
    input.estimatedPromptTokens ??
    estimatePromptTokens(input.promptCharEstimate);
  const ncpE = buildNcpETurnSummary({
    promptChars: effectivePromptTokens * 4,
    outputChars: input.outputCharEstimate,
    forwardPasses,
  });

  // Keep OWM mirror aligned before checkpoint (host SoT may have changed this turn).
  const syncTurn = Math.max(
    0,
    peekNextOwmTurnIndex(owmCtx.owmSessionId, owmCtx.agentScope) - 1,
  );
  syncBbOwmTodosFromHost({
    owmSessionId: owmCtx.owmSessionId,
    agentScope: owmCtx.agentScope,
    assuranceProfile: ecanAssurancePolicy(input.env),
    turnIndex: syncTurn,
  });

  const commitResult = commitOwmCheckpoint({
    sessionId: owmCtx.owmSessionId,
    agentScope: owmCtx.agentScope,
    lastUserMessage: input.lastUser,
    ragDatasetIds: input.ragDatasetIds,
    toolNamesUsed: input.toolNamesUsed,
    planesActive: planes,
    competenceProgram: input.competenceProgram,
    compiler: input.compiler,
    assuranceProfile,
    episodicSnapshot: input.episodicSnapshot,
    episodicSnapshotProvenance: input.episodicSnapshotProvenance,
    episodicInBand: input.episodicInBand,
    assistantPublicText: input.assistantPublicText,
  });

  const p3ViaMcp = usesNeuralMemoryMcp(input.toolNamesUsed);

  const judgedTurnCeiling = commitResult.summary.turnIndex ?? 0;
  const priorJudge = owmCtx.owmSessionId
    ? getLatestLlmJudgeForSession(owmCtx.owmSessionId, {
        beforeTurnIndex: judgedTurnCeiling,
      })
    : null;
  const llmJudgePriorTurn = priorJudge
    ? {
        turnIndex: priorJudge.turnIndex,
        verdict: priorJudge.verdict,
        grounded: priorJudge.grounded,
        rationale: priorJudge.rationale,
      }
    : undefined;

  recordEcanTurnMetrics({
    sessionId: owmCtx.owmSessionId,
    ncpE,
    compiler: input.compiler,
    assuranceProfile,
    ncpBenchArm: input.ncpBenchArm,
  });

  const planeManifest = buildPlaneManifest({
    sessionId: input.sessionId,
    assuranceProfile,
    planesActive: planes,
    estimatedPromptChars: input.promptCharEstimate,
    ragHitCount: input.ragHitCount,
    toolCallsAllowed: input.toolCallsAllowed,
    toolCallsBlocked: input.p4BlockedCount,
    spawnBlocked: input.spawnBlocked,
    toolRoundCount: input.toolRoundCount,
    competenceProgram: input.competenceProgram,
    competenceProgramDetail: competenceProgramDetailFrom(
      input.competenceProgramFull,
    ),
    owmCommit: commitResult.summary,
    p3ViaMcp: p3ViaMcp || undefined,
    ncpE,
    ncpBenchArm: input.ncpBenchArm,
    promptMessageCount: input.promptMessageCount,
    promptProjection: input.promptProjection,
    counterfactualPromptTokens: input.counterfactualPromptTokens,
    estimatedPromptTokensOverride: input.estimatedPromptTokens,
    ncpESlices: input.ncpESlices,
    llmJudgePriorTurn,
  });

  return { planeManifest, ecanSessionId: input.sessionId };
}

export function assertRagScopeOrThrow(
  env: Env,
  requested: string[],
  companionIds: string[],
): void {
  if (!isEcanReferenceEnabled(env)) return;
  const audit = auditRagDatasetIds(requested, companionIds);
  if (!audit.ok) {
    throw new Error(audit.reason);
  }
}

export type ToolAuditInput = {
  openAiToolName: string;
  routeKnown: boolean;
  mcpServerId?: string;
  mcpToolName?: string;
  arguments?: Record<string, unknown>;
};

export function makeToolAuditCallback(env: Env) {
  if (!isEcanReferenceEnabled(env)) return undefined;
  const assurancePolicy = ecanAssurancePolicy(env);
  const argPolicy = getEffectiveMcpToolArgPolicy(env);
  return (input: ToolAuditInput) => {
    const result = auditToolCall(
      input.openAiToolName,
      input.routeKnown,
      assurancePolicy,
    );
    if (!result.ok) {
      return { allow: false, reason: result.reason };
    }
    if (
      argPolicy?.enabled &&
      input.routeKnown &&
      input.mcpServerId &&
      input.mcpToolName
    ) {
      const argAudit = auditMcpToolArguments(argPolicy, {
        mcpServerId: input.mcpServerId,
        mcpToolName: input.mcpToolName,
        arguments: input.arguments ?? {},
      });
      if (!argAudit.ok) {
        return { allow: false, reason: argAudit.reason };
      }
    }
    return { allow: true };
  };
}

export function estimateMessagesChars(
  messages: { role: string; content: string }[],
): number {
  return messages.reduce((n, m) => n + m.content.length, 0);
}