import type { OwmCheckpoint, OwmLedgerEvent, OwmTodo } from "@big-brain/shared";
import { getOwmCheckpointByTurn, listOwmCheckpoints } from "./owm-read.js";
import { listOwmLedgerEventsForTurn } from "./owm-ledger-store.js";
import { listOwmTodos, todosTouchedOnTurn } from "./owm-todo-store.js";

export type OwmTurnTrace = {
  sessionId: string;
  turnIndex: number;
  checkpoint: OwmCheckpoint | null;
  todoDelta: {
    created: OwmTodo[];
    updated: OwmTodo[];
  };
  todos: OwmTodo[];
  ledger: OwmLedgerEvent[];
  turnCount: number;
};

export function buildOwmTurnTrace(
  sessionId: string,
  turnIndex: number,
): OwmTurnTrace | null {
  const checkpoints = listOwmCheckpoints(sessionId, 500);
  const checkpoint = getOwmCheckpointByTurn(sessionId, turnIndex);
  const hasTodosOrLedger =
    listOwmTodos(sessionId).some(
      (t) =>
        t.turnIndexCreated === turnIndex || t.turnIndexUpdated === turnIndex,
    ) || listOwmLedgerEventsForTurn(sessionId, turnIndex).length > 0;
  if (!checkpoint && checkpoints.length === 0 && !hasTodosOrLedger) {
    return null;
  }
  const todoDelta = todosTouchedOnTurn(sessionId, turnIndex);
  return {
    sessionId,
    turnIndex,
    checkpoint,
    todoDelta,
    todos: listOwmTodos(sessionId),
    ledger: listOwmLedgerEventsForTurn(sessionId, turnIndex),
    turnCount: checkpoints.length,
  };
}