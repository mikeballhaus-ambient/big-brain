import { randomUUID } from "node:crypto";
import {
  SessionDelegationCompleteSchema,
  SessionDelegationRequestSchema,
  SessionDelegationSchema,
  type SessionDelegation,
  type SessionDelegationComplete,
  type SessionDelegationRequest,
} from "@big-brain/shared";
import { getDb } from "./db/init.js";
import { appendOwmLedgerEvent } from "./ecan/owm-ledger-store.js";
import { peekNextOwmTurnIndex } from "./ecan/owm-store.js";

let schemaReady = false;

export function ensureSessionDelegationSchema(): void {
  if (schemaReady) return;
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS session_delegations (
      id TEXT PRIMARY KEY,
      parent_session_id TEXT NOT NULL,
      child_session_id TEXT,
      status TEXT NOT NULL,
      title TEXT NOT NULL,
      task_brief TEXT NOT NULL,
      child_dataset_ids_json TEXT NOT NULL,
      child_mcp_server_ids_json TEXT NOT NULL,
      rag_enabled INTEGER NOT NULL,
      max_child_turns INTEGER NOT NULL,
      todo_id TEXT,
      child_program_template_id TEXT,
      result_summary TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_session_deleg_parent
      ON session_delegations (parent_session_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_session_deleg_child
      ON session_delegations (child_session_id);
  `);
  schemaReady = true;
}

type Row = {
  id: string;
  parent_session_id: string;
  child_session_id: string | null;
  status: string;
  title: string;
  task_brief: string;
  child_dataset_ids_json: string;
  child_mcp_server_ids_json: string;
  rag_enabled: number;
  max_child_turns: number;
  todo_id: string | null;
  child_program_template_id: string | null;
  result_summary: string | null;
  created_at: string;
  updated_at: string;
};

function rowToDelegation(row: Row): SessionDelegation {
  return SessionDelegationSchema.parse({
    id: row.id,
    parentSessionId: row.parent_session_id,
    childSessionId: row.child_session_id ?? undefined,
    status: row.status,
    title: row.title,
    taskBrief: row.task_brief,
    childDatasetIds: JSON.parse(row.child_dataset_ids_json) as string[],
    childMcpServerIds: JSON.parse(row.child_mcp_server_ids_json) as string[],
    ragEnabled: row.rag_enabled === 1,
    maxChildTurns: row.max_child_turns,
    todoId: row.todo_id ?? undefined,
    childProgramTemplateId: row.child_program_template_id ?? undefined,
    resultSummary: row.result_summary ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function createSessionDelegation(
  body: SessionDelegationRequest,
): SessionDelegation {
  const parsed = SessionDelegationRequestSchema.parse(body);
  ensureSessionDelegationSchema();
  const now = new Date().toISOString();
  const id = randomUUID();
  const db = getDb();
  db.prepare(
    `INSERT INTO session_delegations (
      id, parent_session_id, child_session_id, status, title, task_brief,
      child_dataset_ids_json, child_mcp_server_ids_json, rag_enabled,
      max_child_turns, todo_id, child_program_template_id, result_summary,
      created_at, updated_at
    ) VALUES (?, ?, NULL, 'pending_ui', ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
  ).run(
    id,
    parsed.parentSessionId,
    parsed.title,
    parsed.taskBrief,
    JSON.stringify(parsed.childDatasetIds ?? []),
    JSON.stringify(parsed.childMcpServerIds ?? []),
    parsed.ragEnabled === false ? 0 : 1,
    parsed.maxChildTurns ?? 3,
    parsed.todoId ?? null,
    parsed.childProgramTemplateId ?? null,
    now,
    now,
  );

  const turnIndex = Math.max(0, peekNextOwmTurnIndex(parsed.parentSessionId) - 1);
  appendOwmLedgerEvent({
    sessionId: parsed.parentSessionId,
    turnIndex,
    eventType: "delegation_requested",
    payload: { delegationId: id, title: parsed.title },
  });

  return getSessionDelegation(id)!;
}

export function getSessionDelegation(id: string): SessionDelegation | undefined {
  ensureSessionDelegationSchema();
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM session_delegations WHERE id = ?`)
    .get(id) as Row | undefined;
  return row ? rowToDelegation(row) : undefined;
}

/** Active child delegation for scoped chat turns (ECAN optional). */
export function getActiveChildDelegation(
  childSessionId: string,
): SessionDelegation | undefined {
  return listSessionDelegations({ childSessionId }).find(
    (d) => d.status === "active" || d.status === "pending_ui",
  );
}

export function countActiveDelegationsForParent(parentSessionId: string): number {
  ensureSessionDelegationSchema();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM session_delegations
       WHERE parent_session_id = ? AND status IN ('pending_ui', 'active')`,
    )
    .get(parentSessionId) as { n: number };
  return row.n;
}

export function listSessionDelegations(query: {
  parentSessionId?: string;
  childSessionId?: string;
}): SessionDelegation[] {
  ensureSessionDelegationSchema();
  const db = getDb();
  let rows: Row[];
  if (query.parentSessionId) {
    rows = db
      .prepare(
        `SELECT * FROM session_delegations WHERE parent_session_id = ?
         ORDER BY created_at DESC LIMIT 50`,
      )
      .all(query.parentSessionId) as Row[];
  } else if (query.childSessionId) {
    rows = db
      .prepare(
        `SELECT * FROM session_delegations WHERE child_session_id = ?
         ORDER BY created_at DESC LIMIT 20`,
      )
      .all(query.childSessionId) as Row[];
  } else {
    return [];
  }
  return rows.map(rowToDelegation);
}

export function bindChildSession(
  id: string,
  childSessionId: string,
):
  | { ok: true; delegation: SessionDelegation }
  | { ok: false; reason: string } {
  ensureSessionDelegationSchema();
  const existing = getSessionDelegation(id);
  if (!existing) return { ok: false, reason: "Delegation not found" };
  if (existing.status !== "pending_ui" && existing.status !== "active") {
    return { ok: false, reason: `Cannot bind child in status ${existing.status}` };
  }
  if (existing.childSessionId && existing.childSessionId !== childSessionId) {
    return { ok: false, reason: "Child session already bound" };
  }
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE session_delegations
       SET child_session_id = ?, status = 'active', updated_at = ?
       WHERE id = ?`,
    )
    .run(childSessionId, now, id);
  return { ok: true, delegation: getSessionDelegation(id)! };
}

export function completeSessionDelegation(
  id: string,
  body: SessionDelegationComplete,
):
  | { ok: true; delegation: SessionDelegation }
  | { ok: false; reason: string } {
  const parsed = SessionDelegationCompleteSchema.parse(body);
  const existing = getSessionDelegation(id);
  if (!existing) return { ok: false, reason: "Delegation not found" };
  if (!existing.childSessionId) {
    return { ok: false, reason: "Child session not bound" };
  }
  if (existing.childSessionId !== parsed.childSessionId) {
    return { ok: false, reason: "Child session does not match delegation" };
  }
  if (existing.status === "completed" || existing.status === "cancelled") {
    return { ok: false, reason: `Already ${existing.status}` };
  }

  const status = parsed.status ?? "completed";
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE session_delegations
       SET status = ?, result_summary = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(status, parsed.resultSummary, now, id);

  const turnIndex = Math.max(
    0,
    peekNextOwmTurnIndex(existing.parentSessionId) - 1,
  );
  appendOwmLedgerEvent({
    sessionId: existing.parentSessionId,
    turnIndex,
    eventType: "delegation_completed",
    payload: {
      delegationId: id,
      childSessionId: parsed.childSessionId,
      status,
    },
  });

  return { ok: true, delegation: getSessionDelegation(id)! };
}