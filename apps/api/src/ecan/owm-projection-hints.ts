import type {
  BuildNeuralMemoryHintsInput,
  OwmLedgerToolPointerHint,
  OwmTodoHintLine,
} from "@big-brain/shared";
import { listOwmLedgerEvents } from "./owm-ledger-store.js";
import { listOwmTodos } from "./owm-todo-store.js";
import { peekNextOwmTurnIndex } from "./owm-store.js";

const LEDGER_POINTER_LIMIT = 8;

function parseToolExecutionPayload(
  payloadJson: string,
): { toolName: string; ok: boolean; byteLen?: number } | null {
  try {
    const p = JSON.parse(payloadJson) as {
      toolName?: string;
      ok?: boolean;
      byteLen?: number;
    };
    if (!p.toolName) return null;
    return {
      toolName: p.toolName,
      ok: p.ok !== false,
      byteLen: typeof p.byteLen === "number" ? p.byteLen : undefined,
    };
  } catch {
    return null;
  }
}

export function loadNeuralMemoryHintsForProjection(
  sessionId: string,
): BuildNeuralMemoryHintsInput {
  const todos: OwmTodoHintLine[] = listOwmTodos(sessionId).map((t) => ({
    id: t.id,
    status: t.status,
    title: t.title,
  }));

  const currentTurn = peekNextOwmTurnIndex(sessionId);
  const ledgerPointers: OwmLedgerToolPointerHint[] = [];
  const ledger = listOwmLedgerEvents(sessionId, 120);
  for (const ev of ledger) {
    if (ev.eventType !== "tool_execution") continue;
    if (ev.turnIndex >= currentTurn) continue;
    const parsed = parseToolExecutionPayload(ev.payloadJson);
    if (!parsed) continue;
    ledgerPointers.push({
      ledgerEventId: ev.id,
      turnIndex: ev.turnIndex,
      toolName: parsed.toolName,
      ok: parsed.ok,
      byteLen: parsed.byteLen,
    });
    if (ledgerPointers.length >= LEDGER_POINTER_LIMIT) break;
  }

  return {
    todos: todos.length ? todos : undefined,
    ledgerPointers: ledgerPointers.length ? ledgerPointers.reverse() : undefined,
  };
}