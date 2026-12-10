/**
 * Companion host checklist SoT — separate from OWM `owm_todos` mirror.
 * Keys: (session_id = owmSessionId, agent_scope).
 */
import { randomUUID } from "node:crypto";
import {
  OwmTodoMutateSchema,
  OwmTodoSchema,
  type OwmTodo,
  type OwmTodoMutate,
  resolveOwmAgentScope,
} from "@big-brain/shared";
import { getDb } from "../db/init.js";
import { listOwmTodos } from "../ecan/owm-todo-store.js";

let schemaReady = false;

export function ensureHostTodoSchema(): void {
  if (schemaReady) return;
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS companion_session_todos (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      agent_scope TEXT NOT NULL DEFAULT 'companion',
      turn_index_created INTEGER NOT NULL DEFAULT 0,
      turn_index_updated INTEGER NOT NULL DEFAULT 0,
      position INTEGER NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'in_progress', 'done', 'cancelled')),
      detail TEXT,
      provenance TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_host_todos_session_scope
      ON companion_session_todos (session_id, agent_scope, position);
  `);
  schemaReady = true;
  migrateLegacyOwmTodosIntoHost();
}

type HostRow = {
  id: string;
  session_id: string;
  agent_scope: string;
  turn_index_created: number;
  turn_index_updated: number;
  position: number;
  title: string;
  status: string;
  detail: string | null;
  provenance: string;
  created_at: string;
  updated_at: string;
};

function rowToTodo(row: HostRow): OwmTodo {
  return OwmTodoSchema.parse({
    id: row.id,
    sessionId: row.session_id,
    turnIndexCreated: row.turn_index_created,
    turnIndexUpdated: row.turn_index_updated,
    position: row.position,
    title: row.title,
    status: row.status,
    detail: row.detail ?? undefined,
    agentScope: row.agent_scope,
    provenance: row.provenance,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

/** One-time: copy owm_todos rows into host when host is empty for that partition. */
function migrateLegacyOwmTodosIntoHost(): void {
  const db = getDb();
  try {
    const owmExists = db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='owm_todos'`,
      )
      .get() as { name?: string } | undefined;
    if (!owmExists?.name) return;
  } catch {
    return;
  }

  const hostCount = (
    db.prepare(`SELECT COUNT(*) AS n FROM companion_session_todos`).get() as {
      n: number;
    }
  ).n;
  if (hostCount > 0) return;

  let owmRows: HostRow[] = [];
  try {
    owmRows = db
      .prepare(
        `SELECT id, session_id, agent_scope, turn_index_created, turn_index_updated,
                position, title, status, detail, provenance, created_at, updated_at
         FROM owm_todos
         ORDER BY position ASC, created_at ASC`,
      )
      .all() as HostRow[];
  } catch {
    return;
  }
  if (owmRows.length === 0) return;

  const insert = db.prepare(`
    INSERT OR IGNORE INTO companion_session_todos (
      id, session_id, agent_scope, turn_index_created, turn_index_updated,
      position, title, status, detail, provenance, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const tx = db.transaction(() => {
    for (const r of owmRows) {
      insert.run(
        r.id,
        r.session_id,
        r.agent_scope || "companion",
        r.turn_index_created,
        r.turn_index_updated,
        r.position,
        r.title,
        r.status,
        r.detail,
        r.provenance || "user",
        r.created_at,
        r.updated_at,
      );
    }
  });
  tx();
  console.log(
    `[big-brain] Migrated ${owmRows.length} owm_todos row(s) into companion_session_todos (host SoT)`,
  );
}

export function listHostTodos(
  owmSessionId: string,
  agentScope?: string,
): OwmTodo[] {
  ensureHostTodoSchema();
  const db = getDb();
  const scope = resolveOwmAgentScope(agentScope);
  const rows = db
    .prepare(
      `SELECT id, session_id, agent_scope, turn_index_created, turn_index_updated,
              position, title, status, detail, provenance, created_at, updated_at
       FROM companion_session_todos
       WHERE session_id = ? AND agent_scope = ?
       ORDER BY position ASC, created_at ASC`,
    )
    .all(owmSessionId, scope) as HostRow[];
  return rows.map(rowToTodo);
}

function listOpenHostIds(owmSessionId: string, agentScope: string): string[] {
  return listHostTodos(owmSessionId, agentScope)
    .filter((t) => t.status === "pending" || t.status === "in_progress")
    .map((t) => t.id);
}

export type MutateHostTodosResult =
  | {
      ok: true;
      todos: OwmTodo[];
      addedIds: string[];
      updatedIds: string[];
    }
  | { ok: false; reason: string; missingIds?: string[] };

/** LLMs occasionally send `description` on todo_add items instead of `detail`. */
export function normalizeTodoMutatePayload(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  const b = body as Record<string, unknown>;
  if (!Array.isArray(b.add)) return body;
  const add = b.add.map((item) => {
    if (!item || typeof item !== "object") return item;
    const row = item as Record<string, unknown>;
    const detail =
      typeof row.detail === "string" ? row.detail.trim() : "";
    const description =
      typeof row.description === "string" ? row.description.trim() : "";
    if (detail || !description) return item;
    const { description: _d, ...rest } = row;
    return { ...rest, detail: description };
  });
  return { ...b, add };
}

export function mutateHostTodos(input: {
  owmSessionId: string;
  agentScope?: string;
  body: OwmTodoMutate;
  turnIndex?: number;
}): MutateHostTodosResult {
  const parsed = OwmTodoMutateSchema.safeParse(input.body);
  if (!parsed.success) {
    return { ok: false, reason: "Invalid todo mutate payload" };
  }
  ensureHostTodoSchema();
  const agentScope = resolveOwmAgentScope(input.agentScope);
  const turnIndex = input.turnIndex ?? 0;
  const db = getDb();
  const now = new Date().toISOString();
  const addedIds: string[] = [];
  const updatedIds: string[] = [];
  const provenance = parsed.data.provenance;

  const maxPosRow = db
    .prepare(
      `SELECT COALESCE(MAX(position), -1) AS max_pos FROM companion_session_todos
       WHERE session_id = ? AND agent_scope = ?`,
    )
    .get(input.owmSessionId, agentScope) as { max_pos: number };
  let nextPos = maxPosRow.max_pos + 1;

  const addList = parsed.data.add ?? [];
  let updateList = [...(parsed.data.updates ?? [])];
  if (parsed.data.cancelAllOpen) {
    const openIds = listOpenHostIds(input.owmSessionId, agentScope);
    const touched = new Set(updateList.map((u) => u.id));
    for (const id of openIds) {
      if (!touched.has(id)) {
        updateList.push({ id, status: "cancelled" });
      }
    }
  }

  if (addList.length === 0 && updateList.length === 0) {
    return {
      ok: true,
      todos: listHostTodos(input.owmSessionId, agentScope),
      addedIds,
      updatedIds,
    };
  }

  const existingIds = new Set(
    listHostTodos(input.owmSessionId, agentScope).map((t) => t.id),
  );
  const missingIds = [
    ...new Set(
      updateList
        .map((u) => u.id)
        .filter((id) => typeof id === "string" && !existingIds.has(id)),
    ),
  ];
  if (missingIds.length > 0) {
    return {
      ok: false,
      reason: `Todo id(s) not found: ${missingIds.join(", ")}. Run todo_list (or use digest.todos ids) and pass exact UUID ids.`,
      missingIds,
    };
  }

  const insert = db.prepare(`
    INSERT INTO companion_session_todos (
      id, session_id, agent_scope, turn_index_created, turn_index_updated,
      position, title, status, detail, provenance, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)
  `);
  const update = db.prepare(`
    UPDATE companion_session_todos
    SET status = ?, turn_index_updated = ?, updated_at = ?, provenance = ?
    WHERE id = ? AND session_id = ? AND agent_scope = ?
  `);

  const tx = db.transaction(() => {
    for (const item of addList) {
      const id = randomUUID();
      const scope =
        typeof item.agentScope === "string" && item.agentScope.trim()
          ? item.agentScope.trim().slice(0, 128)
          : agentScope;
      insert.run(
        id,
        input.owmSessionId,
        scope,
        turnIndex,
        turnIndex,
        nextPos++,
        item.title,
        item.detail ?? null,
        provenance,
        now,
        now,
      );
      addedIds.push(id);
    }
    for (const item of updateList) {
      const res = update.run(
        item.status,
        turnIndex,
        now,
        provenance,
        item.id,
        input.owmSessionId,
        agentScope,
      );
      if (res.changes > 0) updatedIds.push(item.id);
    }
  });
  tx();

  return {
    ok: true,
    todos: listHostTodos(input.owmSessionId, agentScope),
    addedIds,
    updatedIds,
  };
}

/** Rebuild host idMap entries from existing OWM detail markers (optional helper). */
export function hostTodosExistForScope(
  owmSessionId: string,
  agentScope?: string,
): boolean {
  return listHostTodos(owmSessionId, agentScope).length > 0;
}

/** Ensure host has data even if migration ran before owm_todos existed. */
export function ensureHostPartitionMigrated(
  owmSessionId: string,
  agentScope?: string,
): void {
  ensureHostTodoSchema();
  if (hostTodosExistForScope(owmSessionId, agentScope)) return;
  const scope = resolveOwmAgentScope(agentScope);
  let owm: OwmTodo[] = [];
  try {
    owm = listOwmTodos(owmSessionId, scope);
  } catch {
    return;
  }
  if (owm.length === 0) return;
  const db = getDb();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO companion_session_todos (
      id, session_id, agent_scope, turn_index_created, turn_index_updated,
      position, title, status, detail, provenance, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const tx = db.transaction(() => {
    for (const t of owm) {
      insert.run(
        t.id,
        owmSessionId,
        scope,
        t.turnIndexCreated,
        t.turnIndexUpdated,
        t.position,
        t.title,
        t.status,
        t.detail ?? null,
        t.provenance,
        t.createdAt,
        t.updatedAt,
      );
    }
  });
  tx();
}
