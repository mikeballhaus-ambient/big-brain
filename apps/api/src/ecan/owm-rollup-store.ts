import { randomUUID } from "node:crypto";
import type { OwmProjectionRollupSlice } from "@big-brain/shared";
import { getDb } from "../db/init.js";
import { ensureOwmSchema } from "./owm-store.js";

let rollupSchemaEnsured = false;

export function ensureOwmRollupSchema(): void {
  ensureOwmSchema();
  if (rollupSchemaEnsured) return;
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS owm_rollups (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      from_turn_index INTEGER NOT NULL,
      to_turn_index INTEGER NOT NULL,
      summary_text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_owm_rollup_range
      ON owm_rollups (session_id, from_turn_index, to_turn_index);
  `);
  rollupSchemaEnsured = true;
}

export function recordOwmRollupIfNew(
  sessionId: string,
  rollup: OwmProjectionRollupSlice,
): boolean {
  ensureOwmRollupSchema();
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT id FROM owm_rollups WHERE session_id = ? AND from_turn_index = ? AND to_turn_index = ?`,
    )
    .get(sessionId, rollup.fromTurnIndex, rollup.toTurnIndex) as
    | { id: string }
    | undefined;
  if (existing) return false;
  db.prepare(
    `INSERT INTO owm_rollups (id, session_id, from_turn_index, to_turn_index, summary_text, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    sessionId,
    rollup.fromTurnIndex,
    rollup.toTurnIndex,
    rollup.summaryText.slice(0, 6000),
    new Date().toISOString(),
  );
  return true;
}

export function listOwmRollups(sessionId: string, limit = 20) {
  ensureOwmRollupSchema();
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT from_turn_index, to_turn_index, summary_text, created_at
       FROM owm_rollups WHERE session_id = ?
       ORDER BY to_turn_index DESC LIMIT ?`,
    )
    .all(sessionId, limit) as Array<{
    from_turn_index: number;
    to_turn_index: number;
    summary_text: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    fromTurnIndex: r.from_turn_index,
    toTurnIndex: r.to_turn_index,
    summaryText: r.summary_text,
    createdAt: r.created_at,
  }));
}