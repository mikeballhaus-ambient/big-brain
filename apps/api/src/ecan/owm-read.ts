import { OwmCheckpointSchema, type OwmCheckpoint } from "@big-brain/shared";
import { getDb } from "../db/init.js";
import { ensureOwmSchema } from "./owm-store.js";

export function listOwmCheckpoints(
  sessionId: string,
  limit = 50,
): OwmCheckpoint[] {
  ensureOwmSchema();
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT checkpoint_json FROM owm_checkpoints
       WHERE session_id = ?
       ORDER BY turn_index DESC
       LIMIT ?`,
    )
    .all(sessionId, limit) as { checkpoint_json: string }[];

  const out: OwmCheckpoint[] = [];
  for (const row of rows) {
    try {
      const parsed = OwmCheckpointSchema.parse(JSON.parse(row.checkpoint_json));
      out.push(parsed);
    } catch {
      /* skip corrupt row */
    }
  }
  return out.reverse();
}

export function getOwmCheckpointByTurn(
  sessionId: string,
  turnIndex: number,
): OwmCheckpoint | null {
  ensureOwmSchema();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT checkpoint_json FROM owm_checkpoints
       WHERE session_id = ? AND turn_index = ?`,
    )
    .get(sessionId, turnIndex) as { checkpoint_json: string } | undefined;
  if (!row) return null;
  try {
    return OwmCheckpointSchema.parse(JSON.parse(row.checkpoint_json));
  } catch {
    return null;
  }
}