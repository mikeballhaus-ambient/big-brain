import { randomUUID } from "node:crypto";
import type {
  DelegationJudgeHold,
  LlmJudgeResponse,
  SessionDelegationRequest,
} from "@big-brain/shared";
import {
  DelegationJudgeHoldSchema,
  SessionDelegationRequestSchema,
} from "@big-brain/shared";
import { getDb } from "../db/init.js";

let schemaEnsured = false;

function ensureSchema(): void {
  if (schemaEnsured) return;
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS delegation_judge_holds (
      id TEXT PRIMARY KEY,
      parent_session_id TEXT NOT NULL,
      title TEXT NOT NULL,
      task_brief TEXT NOT NULL,
      request_json TEXT NOT NULL,
      verdict TEXT NOT NULL,
      grounded TEXT NOT NULL,
      rationale TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_delegation_hold_parent
      ON delegation_judge_holds (parent_session_id, status, created_at);
  `);
  schemaEnsured = true;
}

function rowToHold(row: {
  id: string;
  parent_session_id: string;
  title: string;
  task_brief: string;
  request_json: string;
  verdict: string;
  grounded: string;
  rationale: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
}): DelegationJudgeHold {
  const request = SessionDelegationRequestSchema.parse(
    JSON.parse(row.request_json) as unknown,
  );
  return DelegationJudgeHoldSchema.parse({
    id: row.id,
    parentSessionId: row.parent_session_id,
    title: row.title,
    taskBrief: row.task_brief,
    verdict: row.verdict,
    grounded: row.grounded,
    rationale: row.rationale,
    status: row.status,
    request,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at ?? undefined,
  });
}

export function createDelegationJudgeHold(input: {
  request: SessionDelegationRequest;
  judge: LlmJudgeResponse;
  status: DelegationJudgeHold["status"];
}): DelegationJudgeHold {
  ensureSchema();
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO delegation_judge_holds (
        id, parent_session_id, title, task_brief, request_json,
        verdict, grounded, rationale, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      input.request.parentSessionId,
      input.request.title,
      input.request.taskBrief,
      JSON.stringify(input.request),
      input.judge.verdict,
      input.judge.grounded,
      input.judge.rationale.slice(0, 500),
      input.status,
      createdAt,
    );
  return rowToHold({
    id,
    parent_session_id: input.request.parentSessionId,
    title: input.request.title,
    task_brief: input.request.taskBrief,
    request_json: JSON.stringify(input.request),
    verdict: input.judge.verdict,
    grounded: input.judge.grounded,
    rationale: input.judge.rationale.slice(0, 500),
    status: input.status,
    created_at: createdAt,
    resolved_at: null,
  });
}

export function getDelegationJudgeHold(
  id: string,
): DelegationJudgeHold | null {
  ensureSchema();
  const row = getDb()
    .prepare(`SELECT * FROM delegation_judge_holds WHERE id = ?`)
    .get(id) as
    | {
        id: string;
        parent_session_id: string;
        title: string;
        task_brief: string;
        request_json: string;
        verdict: string;
        grounded: string;
        rationale: string;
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

export function listPendingDelegationHolds(
  parentSessionId: string,
  limit = 10,
): DelegationJudgeHold[] {
  ensureSchema();
  const rows = getDb()
    .prepare(
      `SELECT * FROM delegation_judge_holds
       WHERE parent_session_id = ? AND status = 'pending_human_review'
       ORDER BY created_at DESC LIMIT ?`,
    )
    .all(parentSessionId, limit) as Array<{
    id: string;
    parent_session_id: string;
    title: string;
    task_brief: string;
    request_json: string;
    verdict: string;
    grounded: string;
    rationale: string;
    status: string;
    created_at: string;
    resolved_at: string | null;
  }>;
  return rows
    .map((row) => {
      try {
        return rowToHold(row);
      } catch {
        return null;
      }
    })
    .filter((h): h is DelegationJudgeHold => h != null);
}

export function resolveDelegationJudgeHold(
  id: string,
  status: "approved" | "rejected",
): DelegationJudgeHold | null {
  ensureSchema();
  const resolvedAt = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE delegation_judge_holds SET status = ?, resolved_at = ? WHERE id = ? AND status = 'pending_human_review'`,
    )
    .run(status, resolvedAt, id);
  return getDelegationJudgeHold(id);
}

export function parentSessionHasPendingDelegationHold(
  parentSessionId: string,
): boolean {
  return listPendingDelegationHolds(parentSessionId, 1).length > 0;
}