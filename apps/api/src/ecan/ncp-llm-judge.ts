import type {
  EcanLlmJudgeMinRisk,
  PlaneManifest,
} from "@big-brain/shared";
import {
  computeTurnAuditRiskBand,
  llmJudgeMeetsAuditThreshold,
  parseLlmJudgeResponse,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { openAiChatCompletion } from "../llm/openai-chat.js";
import { appendOwmLedgerEvent } from "./owm-ledger-store.js";
import { recordLlmJudgeReview } from "./llm-judge-store.js";
import { createSessionJudgeHold } from "./session-judge-hold-store.js";
import { isSessionJudgeGateEnabled } from "./session-execution-gate.js";
import { broadcast } from "../ws/hub.js";

function parseJudgeMinRisk(env: Env): EcanLlmJudgeMinRisk {
  const raw = env.BB_ECAN_LLM_JUDGE_MIN_RISK?.trim().toLowerCase();
  if (raw === "medium" || raw === "high") return raw;
  return "off";
}

const JUDGE_SYSTEM = `You are an NCP quality reviewer (not the chat agent). This is a separate review pass after the user already received the assistant reply.

Given audit facts and the assistant text, return JSON only:
{
  "verdict": "allow" | "deny" | "human_review",
  "grounded": "yes" | "no" | "unclear",
  "rationale": "one short sentence"
}

Verdict rules:
- "allow" — acceptable to continue without escalation.
- "deny" — clear policy/grounding failure (for metrics; does not revoke the already-sent reply).
- "human_review" — ambiguous or high-stakes; a human should inspect before trusting this thread further.`;

/**
 * Optional **second** LLM call, gated by deterministic audit risk (not P4).
 * Records structured verdict to SQLite + ledger.
 * When session gate is on, deny/human_review pauses further execution (reference supervisor pattern).
 */
export function scheduleOptionalLlmJudge(input: {
  env: Env;
  sessionId: string | undefined;
  manifest: PlaneManifest;
  assistantPublicText: string;
  ecanReferenceEnabled: boolean;
}): void {
  const minRisk = parseJudgeMinRisk(input.env);
  if (minRisk === "off" || !input.sessionId) return;

  const band = computeTurnAuditRiskBand(input.manifest, {
    ecanReferenceEnabled: input.ecanReferenceEnabled,
  });
  if (!llmJudgeMeetsAuditThreshold(band, minRisk)) return;

  const sessionId = input.sessionId;
  const turnIndex = input.manifest.owmCommit?.turnIndex ?? 0;

  void (async () => {
    const user = JSON.stringify({
      auditRiskBand: band,
      minRiskGate: minRisk,
      assuranceProfile: input.manifest.p4.assuranceProfile,
      toolCallsBlocked: input.manifest.p4.toolCallsBlocked ?? 0,
      toolCallsAllowed: input.manifest.p4.toolCallsAllowed ?? 0,
      spawnPrimitivesBlocked: input.manifest.p4.spawnPrimitivesBlocked ?? false,
      owmCommitCommitted: input.manifest.owmCommit?.committed !== false,
      owmCommitBlockReason: input.manifest.owmCommit?.blockReason,
      episodicProjection: input.manifest.owmCommit?.episodicProjection,
      ragHitCount: input.manifest.ragHitCount ?? 0,
      ncpBenchArm: input.manifest.ncpBenchArm,
      assistantExcerpt: input.assistantPublicText.slice(0, 2000),
    });

    try {
      const raw = await openAiChatCompletion(
        input.env,
        [
          { role: "system", content: JUDGE_SYSTEM },
          { role: "user", content: user },
        ],
        { temperature: 0, maxOutputTokens: 220 },
      );
      const parsed =
        parseLlmJudgeResponse(raw) ?? {
          verdict: "human_review" as const,
          grounded: "unclear" as const,
          rationale: "Judge returned unparsable JSON",
        };

      const record = recordLlmJudgeReview({
        sessionId,
        turnIndex,
        auditRiskBand: band,
        minRiskGate: minRisk,
        verdict: parsed.verdict,
        grounded: parsed.grounded,
        rationale: parsed.rationale,
      });

      appendOwmLedgerEvent({
        sessionId,
        turnIndex,
        eventType: "llm_judge_review",
        payload: {
          auditRiskBand: band,
          minRiskGate: minRisk,
          verdict: record.verdict,
          grounded: record.grounded,
          rationale: record.rationale,
        },
      });

      if (
        isSessionJudgeGateEnabled(input.env) &&
        (parsed.verdict === "deny" || parsed.verdict === "human_review")
      ) {
        const hold = createSessionJudgeHold({
          sessionId,
          turnIndex,
          verdict: parsed.verdict,
          grounded: parsed.grounded,
          rationale: parsed.rationale,
          assistantExcerpt: input.assistantPublicText.slice(0, 2000),
          auditRiskBand: band,
        });
        appendOwmLedgerEvent({
          sessionId,
          turnIndex,
          eventType: "session_judge_hold",
          payload: {
            holdId: hold.id,
            verdict: hold.verdict,
            rationale: hold.rationale,
          },
        });
        broadcast("system", "session.judge_hold", {
          holdId: hold.id,
          sessionId: hold.sessionId,
          turnIndex: hold.turnIndex,
          verdict: hold.verdict,
          rationale: hold.rationale,
        });
      }
    } catch (err) {
      appendOwmLedgerEvent({
        sessionId,
        turnIndex,
        eventType: "llm_judge_error",
        payload: {
          message: err instanceof Error ? err.message : String(err),
        },
      });
    }
  })();
}