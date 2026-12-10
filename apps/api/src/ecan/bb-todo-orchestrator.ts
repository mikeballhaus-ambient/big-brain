/**
 * Host-side orchestrator seed — writes companion SoT then mirrors to OWM.
 */
import type { AssurancePolicy } from "@big-brain/shared";
import { normalizeOrchestratorTodoTitle } from "@ecan-framework/node";
import { resolveBbOwmContext } from "./bb-owm-session-scope.js";
import { syncBbOwmTodosFromHost } from "./bb-owm-todo-sync.js";
import { peekNextOwmTurnIndex } from "./owm-store.js";
import {
  ensureHostPartitionMigrated,
  listHostTodos,
  mutateHostTodos,
} from "../session-todos/host-todo-store.js";

const REMIND_RE = /\b(?:remind\s+me\s+to|todo:)\s+(.+?)(?:\.|$)/i;
const MCP_TODO_INSTRUCTION_RE =
  /\b(?:todo_add|todo_remove|todo_list|todo_set_status|session\s+todo\s+tools?|use\s+the\s+todo\s+tools)\b/i;

function titlesMatch(a: string, b: string): boolean {
  return (
    normalizeOrchestratorTodoTitle(a).toLowerCase() ===
    normalizeOrchestratorTodoTitle(b).toLowerCase()
  );
}

/** Seed host todos from simple rules; sync to OWM when mutated. */
export function bbOrchestratorTodosFromUserMessage(input: {
  chatTabSessionId: string;
  lastUser: string;
  assuranceProfile: AssurancePolicy | string;
}): string[] {
  if (MCP_TODO_INSTRUCTION_RE.test(input.lastUser)) return [];
  const match = input.lastUser.match(REMIND_RE);
  if (!match?.[1]?.trim()) return [];
  const title = normalizeOrchestratorTodoTitle(match[1]);
  if (!title) return [];

  const ctx = resolveBbOwmContext(input.chatTabSessionId);
  ensureHostPartitionMigrated(ctx.owmSessionId, ctx.agentScope);
  const open = listHostTodos(ctx.owmSessionId, ctx.agentScope).filter(
    (t) => t.status === "pending" || t.status === "in_progress",
  );
  if (open.some((t) => titlesMatch(t.title, title))) return [];

  const turnIndex = Math.max(
    0,
    peekNextOwmTurnIndex(ctx.owmSessionId, ctx.agentScope) - 1,
  );
  const result = mutateHostTodos({
    owmSessionId: ctx.owmSessionId,
    agentScope: ctx.agentScope,
    body: {
      add: [{ title, agentScope: ctx.agentScope }],
      provenance: "orchestrator",
    },
    turnIndex,
  });
  if (!result.ok) return [];

  syncBbOwmTodosFromHost({
    owmSessionId: ctx.owmSessionId,
    agentScope: ctx.agentScope,
    assuranceProfile: input.assuranceProfile,
    turnIndex,
  });
  return result.addedIds;
}
