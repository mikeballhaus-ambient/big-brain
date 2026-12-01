import { randomUUID } from "node:crypto";
import type {
  CompetenceProgramSummary,
  EcanAssuranceProfile,
  EcanPlaneId,
  OwmCheckpoint,
  OwmCommitSummary,
  OwmProvenance,
} from "@big-brain/shared";
import { episodicProjectionMode } from "@big-brain/shared";
import { getDb } from "../db/init.js";
import { auditOwmPreCommit } from "./owm-commit-audit.js";
import { appendOwmLedgerEvent, countOwmLedgerEventsForTurn } from "./owm-ledger-store.js";
import { countOwmTodos, listOpenTodoIds } from "./owm-todo-store.js";

let p3SchemaEnsured = false;

export function ensureOwmSchema(): void {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS owm_checkpoints (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      checkpoint_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_owm_session ON owm_checkpoints (session_id, turn_index);
  `);
}

export function ensureOwmP3Schema(): void {
  ensureOwmSchema();
  if (p3SchemaEnsured) return;
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS owm_todos (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      agent_scope TEXT NOT NULL DEFAULT 'companion',
      turn_index_created INTEGER NOT NULL,
      turn_index_updated INTEGER NOT NULL,
      position INTEGER NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT,
      provenance TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_owm_todos_session ON owm_todos (session_id, position);

    CREATE TABLE IF NOT EXISTS owm_ledger_events (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_owm_ledger_session ON owm_ledger_events (session_id, turn_index);
  `);
  p3SchemaEnsured = true;
}

export function peekNextOwmTurnIndex(sessionId: string): number {
  ensureOwmSchema();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COALESCE(MAX(turn_index), -1) AS max_idx FROM owm_checkpoints WHERE session_id = ?`,
    )
    .get(sessionId) as { max_idx: number };
  return row.max_idx + 1;
}

function deriveProvenanceByField(input: {
  compiler?: "orchestrator" | "p0";
}): NonNullable<OwmCheckpoint["provenanceByField"]> {
  const programProv: OwmProvenance =
    input.compiler === "p0" ? "model_hypothesis" : "orchestrator";
  return {
    lastUserMessage: "user",
    ragDatasetIds: "orchestrator",
    toolNamesUsed: "tool",
    competenceProgram: programProv,
  };
}

export type OwmCommitResult = {
  checkpoint?: OwmCheckpoint;
  summary: OwmCommitSummary;
};

export function commitOwmCheckpoint(input: {
  sessionId: string;
  lastUserMessage: string;
  ragDatasetIds: string[];
  toolNamesUsed: string[];
  planesActive: EcanPlaneId[];
  competenceProgram?: CompetenceProgramSummary;
  compiler?: "orchestrator" | "p0";
  assuranceProfile?: EcanAssuranceProfile;
  episodicSnapshot?: string;
  episodicSnapshotProvenance?: OwmProvenance;
  episodicInBand?: boolean;
}): OwmCommitResult {
  ensureOwmP3Schema();
  const turnIndex = peekNextOwmTurnIndex(input.sessionId);
  const openTodoIds = listOpenTodoIds(input.sessionId);
  const completedTodoIds = listOwmTodosDoneIds(input.sessionId);
  const provenanceByField = deriveProvenanceByField({
    compiler: input.compiler,
  });
  const checkpoint: OwmCheckpoint = {
    sessionId: input.sessionId,
    turnIndex,
    lastUserMessage: input.lastUserMessage.slice(0, 4000),
    ragDatasetIds: input.ragDatasetIds,
    toolNamesUsed: input.toolNamesUsed,
    planesActive: input.planesActive,
    competenceProgram: input.competenceProgram,
    provenance: provenanceByField.competenceProgram ?? "orchestrator",
    provenanceByField,
    openTodoIds: openTodoIds.length ? openTodoIds : undefined,
    completedTodoIds: completedTodoIds.length ? completedTodoIds : undefined,
    episodicSnapshot: input.episodicSnapshot?.trim() || undefined,
    episodicInBand: input.episodicInBand,
    createdAt: new Date().toISOString(),
  };
  if (checkpoint.episodicSnapshot && input.episodicSnapshotProvenance) {
    checkpoint.provenanceByField = {
      ...checkpoint.provenanceByField,
      episodicSnapshot: input.episodicSnapshotProvenance,
    };
  }
  const profile = input.assuranceProfile ?? "standard";
  const epProv = checkpoint.provenanceByField?.episodicSnapshot;
  const episodicProjection = checkpoint.episodicSnapshot
    ? episodicProjectionMode(
        profile,
        epProv,
        checkpoint.episodicInBand,
      )
    : undefined;

  const preCommit = auditOwmPreCommit(checkpoint, profile);
  const todoCount = countOwmTodos(input.sessionId);

  if (!preCommit.ok) {
    appendOwmLedgerEvent({
      sessionId: input.sessionId,
      turnIndex,
      eventType: "commit_blocked",
      payload: { reason: preCommit.reason },
    });
    return {
      summary: {
        committed: false,
        turnIndex,
        blockReason: preCommit.reason,
        todoCount,
        ledgerEventsThisTurn: countOwmLedgerEventsForTurn(
          input.sessionId,
          turnIndex,
        ),
        openTodoIds: openTodoIds.length ? openTodoIds : undefined,
        episodicProjection,
      },
    };
  }

  const db = getDb();
  db.prepare(
    `INSERT INTO owm_checkpoints (id, session_id, turn_index, checkpoint_json, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    input.sessionId,
    turnIndex,
    JSON.stringify(checkpoint),
    checkpoint.createdAt,
  );

  appendOwmLedgerEvent({
    sessionId: input.sessionId,
    turnIndex,
    eventType: "checkpoint_commit",
    payload: {
      planesActive: input.planesActive,
      toolCount: input.toolNamesUsed.length,
      openTodoCount: openTodoIds.length,
      hasEpisodicSnapshot: Boolean(checkpoint.episodicSnapshot),
    },
  });
  if (checkpoint.episodicSnapshot) {
    appendOwmLedgerEvent({
      sessionId: input.sessionId,
      turnIndex,
      eventType: "episodic_snapshot",
      payload: {
        provenance: input.episodicSnapshotProvenance ?? "orchestrator",
        chars: checkpoint.episodicSnapshot.length,
      },
    });
  }

  const ledgerEventsThisTurn = countOwmLedgerEventsForTurn(
    input.sessionId,
    turnIndex,
  );

  return {
    checkpoint,
    summary: {
      committed: true,
      turnIndex,
      todoCount,
      ledgerEventsThisTurn,
      openTodoIds: openTodoIds.length ? openTodoIds : undefined,
      episodicSnapshotStored: Boolean(checkpoint.episodicSnapshot),
      episodicSnapshotText: checkpoint.episodicSnapshot,
      episodicInBand: input.episodicInBand,
      episodicProjection,
    },
  };
}

function listOwmTodosDoneIds(sessionId: string): string[] {
  const db = getDb();
  ensureOwmP3Schema();
  const rows = db
    .prepare(
      `SELECT id FROM owm_todos WHERE session_id = ? AND status = 'done' ORDER BY position`,
    )
    .all(sessionId) as { id: string }[];
  return rows.map((r) => r.id);
}