import { randomUUID } from "node:crypto";
import type {
  EcanAuditRiskBand,
  EcanLlmJudgeMinRisk,
  LlmJudgeTurnRecord,
  LlmJudgeVerdict,
} from "@big-brain/shared";
import { LlmJudgeTurnRecordSchema } from "@big-brain/shared";
import { getDb } from "../db/init.js";

let schemaEnsured = false;

export function ensureLlmJudgeSchema(): void {
  if (schemaEnsured) return;
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS ecan_llm_judge_reviews (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      audit_risk_band TEXT NOT NULL,
      min_risk_gate TEXT NOT NULL,
      verdict TEXT NOT NULL,
      grounded TEXT NOT NULL,
      rationale TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_llm_judge_session
      ON ecan_llm_judge_reviews (session_id, turn_index);
  `);
  schemaEnsured = true;
}

export function recordLlmJudgeReview(input: {
  sessionId: string;
  turnIndex: number;
  auditRiskBand: EcanAuditRiskBand;
  minRiskGate: EcanLlmJudgeMinRisk;
  verdict: LlmJudgeVerdict;
  grounded: "yes" | "no" | "unclear";
  rationale: string;
}): LlmJudgeTurnRecord {
  ensureLlmJudgeSchema();
  const createdAt = new Date().toISOString();
  const id = randomUUID();
  getDb()
    .prepare(
      `INSERT INTO ecan_llm_judge_reviews (
        id, session_id, turn_index, audit_risk_band, min_risk_gate,
        verdict, grounded, rationale, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.sessionId,
      input.turnIndex,
      input.auditRiskBand,
      input.minRiskGate,
      input.verdict,
      input.grounded,
      input.rationale.slice(0, 500),
      createdAt,
    );
  const record = LlmJudgeTurnRecordSchema.parse({
    sessionId: input.sessionId,
    turnIndex: input.turnIndex,
    auditRiskBand: input.auditRiskBand,
    minRiskGate: input.minRiskGate,
    verdict: input.verdict,
    grounded: input.grounded,
    rationale: input.rationale.slice(0, 500),
    createdAt,
  });
  return record;
}

export function getLatestLlmJudgeForSession(
  sessionId: string,
  opts?: { beforeTurnIndex?: number },
): LlmJudgeTurnRecord | null {
  ensureLlmJudgeSchema();
  const before = opts?.beforeTurnIndex;
  const row = getDb()
    .prepare(
      before != null
        ? `SELECT session_id, turn_index, audit_risk_band, min_risk_gate,
              verdict, grounded, rationale, created_at
       FROM ecan_llm_judge_reviews
       WHERE session_id = ? AND turn_index < ?
       ORDER BY turn_index DESC, created_at DESC LIMIT 1`
        : `SELECT session_id, turn_index, audit_risk_band, min_risk_gate,
              verdict, grounded, rationale, created_at
       FROM ecan_llm_judge_reviews
       WHERE session_id = ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .get(
      ...(before != null ? [sessionId, before] : [sessionId]),
    ) as
    | {
        session_id: string;
        turn_index: number;
        audit_risk_band: string;
        min_risk_gate: string;
        verdict: string;
        grounded: string;
        rationale: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  try {
    return LlmJudgeTurnRecordSchema.parse({
      sessionId: row.session_id,
      turnIndex: row.turn_index,
      auditRiskBand: row.audit_risk_band,
      minRiskGate: row.min_risk_gate,
      verdict: row.verdict,
      grounded: row.grounded,
      rationale: row.rationale,
      createdAt: row.created_at,
    });
  } catch {
    return null;
  }
}

export function summarizeLlmJudgeReviews(sessionId?: string, limit = 100) {
  ensureLlmJudgeSchema();
  const db = getDb();
  const rows = (sessionId
    ? db
        .prepare(
          `SELECT verdict FROM ecan_llm_judge_reviews WHERE session_id = ? ORDER BY created_at DESC LIMIT ?`,
        )
        .all(sessionId, limit)
    : db
        .prepare(
          `SELECT verdict FROM ecan_llm_judge_reviews ORDER BY created_at DESC LIMIT ?`,
        )
        .all(limit)) as Array<{ verdict: string }>;
  const counts = { allow: 0, deny: 0, human_review: 0 };
  for (const r of rows) {
    if (r.verdict === "allow") counts.allow += 1;
    else if (r.verdict === "deny") counts.deny += 1;
    else if (r.verdict === "human_review") counts.human_review += 1;
  }
  return { reviewedTurns: rows.length, verdictCounts: counts };
}

export function listLlmJudgeReviews(sessionId: string, limit = 30) {
  ensureLlmJudgeSchema();
  const rows = getDb()
    .prepare(
      `SELECT session_id, turn_index, audit_risk_band, min_risk_gate,
              verdict, grounded, rationale, created_at
       FROM ecan_llm_judge_reviews WHERE session_id = ?
       ORDER BY turn_index DESC LIMIT ?`,
    )
    .all(sessionId, limit) as Array<{
    session_id: string;
    turn_index: number;
    audit_risk_band: string;
    min_risk_gate: string;
    verdict: string;
    grounded: string;
    rationale: string;
    created_at: string;
  }>;
  return rows.map((row) =>
    LlmJudgeTurnRecordSchema.parse({
      sessionId: row.session_id,
      turnIndex: row.turn_index,
      auditRiskBand: row.audit_risk_band,
      minRiskGate: row.min_risk_gate,
      verdict: row.verdict,
      grounded: row.grounded,
      rationale: row.rationale,
      createdAt: row.created_at,
    }),
  );
}