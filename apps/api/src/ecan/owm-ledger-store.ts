import { randomUUID } from "node:crypto";
import {
  OwmLedgerEventSchema,
  type OwmLedgerEvent,
} from "@big-brain/shared";
import { getDb } from "../db/init.js";
import { ensureOwmP3Schema } from "./owm-store.js";

export function appendOwmLedgerEvent(input: {
  sessionId: string;
  turnIndex: number;
  eventType: string;
  payload?: Record<string, unknown>;
}): OwmLedgerEvent {
  ensureOwmP3Schema();
  const createdAt = new Date().toISOString();
  const row: OwmLedgerEvent = {
    id: randomUUID(),
    sessionId: input.sessionId,
    turnIndex: input.turnIndex,
    eventType: input.eventType,
    payloadJson: JSON.stringify(input.payload ?? {}),
    createdAt,
  };
  const db = getDb();
  db.prepare(
    `INSERT INTO owm_ledger_events
     (id, session_id, turn_index, event_type, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    row.id,
    row.sessionId,
    row.turnIndex,
    row.eventType,
    row.payloadJson,
    row.createdAt,
  );
  return OwmLedgerEventSchema.parse(row);
}

export function listOwmLedgerEvents(
  sessionId: string,
  limit = 100,
): OwmLedgerEvent[] {
  ensureOwmP3Schema();
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, session_id, turn_index, event_type, payload_json, created_at
       FROM owm_ledger_events
       WHERE session_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(sessionId, limit) as {
    id: string;
    session_id: string;
    turn_index: number;
    event_type: string;
    payload_json: string;
    created_at: string;
  }[];

  const out: OwmLedgerEvent[] = [];
  for (const r of rows) {
    try {
      out.push(
        OwmLedgerEventSchema.parse({
          id: r.id,
          sessionId: r.session_id,
          turnIndex: r.turn_index,
          eventType: r.event_type,
          payloadJson: r.payload_json,
          createdAt: r.created_at,
        }),
      );
    } catch {
      /* skip corrupt */
    }
  }
  return out.reverse();
}

export function countOwmLedgerEventsForTurn(
  sessionId: string,
  turnIndex: number,
): number {
  ensureOwmP3Schema();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n FROM owm_ledger_events
       WHERE session_id = ? AND turn_index = ?`,
    )
    .get(sessionId, turnIndex) as { n: number };
  return row.n;
}

export function listOwmLedgerEventsForTurn(
  sessionId: string,
  turnIndex: number,
): OwmLedgerEvent[] {
  ensureOwmP3Schema();
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, session_id, turn_index, event_type, payload_json, created_at
       FROM owm_ledger_events
       WHERE session_id = ? AND turn_index = ?
       ORDER BY created_at ASC`,
    )
    .all(sessionId, turnIndex) as {
    id: string;
    session_id: string;
    turn_index: number;
    event_type: string;
    payload_json: string;
    created_at: string;
  }[];

  return rows.map((r) =>
    OwmLedgerEventSchema.parse({
      id: r.id,
      sessionId: r.session_id,
      turnIndex: r.turn_index,
      eventType: r.event_type,
      payloadJson: r.payload_json,
      createdAt: r.created_at,
    }),
  );
}