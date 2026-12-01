import type { Env } from "../env.js";
import { parentSessionHasPendingDelegationHold } from "./delegation-hold-store.js";
import { sessionHasPendingJudgeHold } from "./session-judge-hold-store.js";

export function isSessionJudgeGateEnabled(env: Env): boolean {
  const min = env.BB_ECAN_LLM_JUDGE_MIN_RISK ?? "off";
  if (min === "off") return false;
  return env.BB_ECAN_LLM_JUDGE_SESSION_GATE === true;
}

export type SessionExecutionBlock =
  | { blocked: false }
  | {
      blocked: true;
      riskCode: "delegation_judge_hold" | "session_judge_hold";
      error: string;
    };

/**
 * Reference “hold everything up” gate — maps to long-running agent supervisors
 * that must not schedule the next step until review clears.
 */
export function checkSessionExecutionBlocked(
  env: Env,
  sessionId: string,
): SessionExecutionBlock {
  if (parentSessionHasPendingDelegationHold(sessionId)) {
    return {
      blocked: true,
      riskCode: "delegation_judge_hold",
      error:
        "Execution paused: a delegation request is awaiting your approval (LLM judge human_review).",
    };
  }
  if (
    isSessionJudgeGateEnabled(env) &&
    sessionHasPendingJudgeHold(sessionId)
  ) {
    return {
      blocked: true,
      riskCode: "session_judge_hold",
      error:
        "Execution paused: post-turn LLM judge flagged this session (deny or human_review). Acknowledge to continue.",
    };
  }
  return { blocked: false };
}