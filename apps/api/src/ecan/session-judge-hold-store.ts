import { randomUUID } from "node:crypto";
import type { LlmJudgeVerdict, SessionJudgeHold } from "@big-brain/shared";
import { SessionJudgeHoldSchema } from "@big-brain/shared";
import { getDb } from "../db/init.js";

let schemaEnsured = false;

function ensureSchema(): void {
  if (schemaEnsured) return;
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS session_judge_holds (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      verdict TEXT NOT NULL,
      grounded TEXT NOT NULL,
      rationale TEXT NOT NULL,
      assistant_excerpt TEXT NOT NULL,
      audit_risk_band TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_session_judge_hold_session
      ON session_judge_holds (session_id, status, created_at);
  `);
  schemaEnsured = true;
}

function rowToHold(row: {
  id: string;
  session_id: string;
  turn_index: number;
  verdict: string;
  grounded: string;
  rationale: string;
  assistant_excerpt: string;
  audit_risk_band: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
}): SessionJudgeHold {
  return SessionJudgeHoldSchema.parse({
    id: row.id,
    sessionId: row.session_id,
    turnIndex: row.turn_index,
    verdict: row.verdict,
    grounded: row.grounded,
    rationale: row.rationale,
    assistantExcerpt: row.assistant_excerpt,
    auditRiskBand: row.audit_risk_band,
    status: row.status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at ?? undefined,
  });
}

export function createSessionJudgeHold(input: {
  sessionId: string;
  turnIndex: number;
  verdict: LlmJudgeVerdict;
  grounded: "yes" | "no" | "unclear";
  rationale: string;
  assistantExcerpt: string;
  auditRiskBand: string;
}): SessionJudgeHold {
  ensureSchema();
  const db = getDb();
  db.prepare(
    `UPDATE session_judge_holds SET status = 'continued', resolved_at = ?
     WHERE session_id = ? AND status = 'pending'`,
  ).run(new Date().toISOString(), input.sessionId);

  const id = randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO session_judge_holds (
      id, session_id, turn_index, verdict, grounded, rationale,
      assistant_excerpt, audit_risk_band, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
  ).run(
    id,
    input.sessionId,
    input.turnIndex,
    input.verdict,
    input.grounded,
    input.rationale.slice(0, 500),
    input.assistantExcerpt.slice(0, 2000),
    input.auditRiskBand,
    createdAt,
  );
  return rowToHold({
    id,
    session_id: input.sessionId,
    turn_index: input.turnIndex,
    verdict: input.verdict,
    grounded: input.grounded,
    rationale: input.rationale.slice(0, 500),
    assistant_excerpt: input.assistantExcerpt.slice(0, 2000),
    audit_risk_band: input.auditRiskBand,
    status: "pending",
    created_at: createdAt,
    resolved_at: null,
  });
}

export function listPendingSessionJudgeHolds(
  sessionId: string,
  limit = 5,
): SessionJudgeHold[] {
  ensureSchema();
  const rows = getDb()
    .prepare(
      `SELECT * FROM session_judge_holds
       WHERE session_id = ? AND status = 'pending'
       ORDER BY created_at DESC LIMIT ?`,
    )
    .all(sessionId, limit) as Array<{
    id: string;
    session_id: string;
    turn_index: number;
    verdict: string;
    grounded: string;
    rationale: string;
    assistant_excerpt: string;
    audit_risk_band: string;
    status: string;
    created_at: string;
    resolved_at: string | null;
  }>;
  return rows.map(rowToHold);
}

export function getSessionJudgeHold(id: string): SessionJudgeHold | null {
  ensureSchema();
  const row = getDb()
    .prepare(`SELECT * FROM session_judge_holds WHERE id = ?`)
    .get(id) as
    | {
        id: string;
        session_id: string;
        turn_index: number;
        verdict: string;
        grounded: string;
        rationale: string;
        assistant_excerpt: string;
        audit_risk_band: string;
        status: string;
        created_at: string;
        resolved_at: string | null;
      }
    | undefined;
  if (!row) return null;
  try {
    return rowToHold(row);
  } catch {
    return null;
  }
}

export function continueSessionJudgeHold(id: string): SessionJudgeHold | null {
  ensureSchema();
  const resolvedAt = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE session_judge_holds SET status = 'continued', resolved_at = ?
       WHERE id = ? AND status = 'pending'`,
    )
    .run(resolvedAt, id);
  return getSessionJudgeHold(id);
}

export function sessionHasPendingJudgeHold(sessionId: string): boolean {
  return listPendingSessionJudgeHolds(sessionId, 1).length > 0;
}