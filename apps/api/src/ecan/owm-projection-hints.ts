import type {
  BuildNeuralMemoryHintsInput,
  OwmLedgerToolPointerHint,
  OwmTodoHintLine,
} from "@big-brain/shared";
import { listOwmToolPointerHints } from "@ecan-framework/node";
import { resolveBbOwmContext } from "./bb-owm-session-scope.js";
import { listBbToolPointers } from "./tool-pointer-ring.js";
import {
  ensureHostPartitionMigrated,
  listHostTodos,
} from "../session-todos/host-todo-store.js";

function filterPointersForAgent(
  pointers: OwmLedgerToolPointerHint[],
  agentScope: string,
): OwmLedgerToolPointerHint[] {
  return pointers.filter(
    (p) => !p.agentId || p.agentId === agentScope,
  );
}

/**
 * Neural memory hints for OWM projection — host todos + lifetime ledger digests.
 * Pass chat tab session id; resolves to (owmSessionId, agentScope).
 */
export function loadNeuralMemoryHintsForProjection(
  chatTabSessionId: string,
): BuildNeuralMemoryHintsInput {
  const ctx = resolveBbOwmContext(chatTabSessionId);
  ensureHostPartitionMigrated(ctx.owmSessionId, ctx.agentScope);

  const todos: OwmTodoHintLine[] = listHostTodos(
    ctx.owmSessionId,
    ctx.agentScope,
  ).map((t) => ({
    id: t.id,
    status: t.status,
    title: t.title,
  }));

  let ledgerPointers: OwmLedgerToolPointerHint[] = filterPointersForAgent(
    listBbToolPointers(ctx.owmSessionId),
    ctx.agentScope,
  );

  if (ledgerPointers.length === 0) {
    try {
      ledgerPointers = filterPointersForAgent(
        listOwmToolPointerHints(ctx.owmSessionId, {
          limit: 10_000,
          eventTypes: ["tool_result", "tool_execution", "void_tool_result"],
          agentScope: ctx.agentScope,
        }),
        ctx.agentScope,
      );
    } catch {
      ledgerPointers = [];
    }
  }

  return {
    todos: todos.length ? todos : undefined,
    ledgerPointers: ledgerPointers.length ? ledgerPointers : undefined,
    todoToolName: "todo_list",
    recallToolName: "memory_ledger_get",
    hostPrefix: "[Companion]",
  };
}
