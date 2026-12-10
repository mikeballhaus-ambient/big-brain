/**
 * Mirror companion host todos into OWM via syncOwmTodosFromForeignList.
 */
import type { AssurancePolicy, OwmTodoStatus } from "@big-brain/shared";
import { syncOwmTodosFromForeignList } from "@ecan-framework/node";
import {
  bbOwmSyncMapKey,
  resolveBbOwmContext,
} from "./bb-owm-session-scope.js";
import {
  ensureHostPartitionMigrated,
  listHostTodos,
} from "../session-todos/host-todo-store.js";

export const BB_TODO_ID_MARKER = "bbTodoId=";

/** Per owmSessionId::agentScope → Map<hostTodoId, owmUuid> */
const idMaps = new Map<string, Map<string, string>>();

function getIdMap(owmSessionId: string, agentScope: string): Map<string, string> {
  const k = bbOwmSyncMapKey(owmSessionId, agentScope);
  let m = idMaps.get(k);
  if (!m) {
    m = new Map();
    idMaps.set(k, m);
  }
  return m;
}

export function clearBbOwmTodoSyncMaps(owmSessionId: string): void {
  const prefix = `${owmSessionId}::`;
  for (const k of [...idMaps.keys()]) {
    if (k.startsWith(prefix)) idMaps.delete(k);
  }
}

function mapHostStatusToOwm(status: string): OwmTodoStatus {
  if (status === "done") return "done";
  if (status === "in_progress") return "in_progress";
  if (status === "cancelled") return "cancelled";
  return "pending";
}

/**
 * After a mutating host todo change, mirror into OWM for this partition.
 * Failures warn only — host SoT remains authoritative.
 */
export function syncBbOwmTodosFromHost(input: {
  owmSessionId: string;
  agentScope: string;
  assuranceProfile: AssurancePolicy | string;
  turnIndex?: number;
}): void {
  try {
    ensureHostPartitionMigrated(input.owmSessionId, input.agentScope);
    const todos = listHostTodos(input.owmSessionId, input.agentScope);
    const map = getIdMap(input.owmSessionId, input.agentScope);
    const result = syncOwmTodosFromForeignList({
      sessionId: input.owmSessionId,
      agentScope: input.agentScope,
      items: todos.map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
      })),
      idMarker: BB_TODO_ID_MARKER,
      mapStatus: mapHostStatusToOwm,
      assuranceProfile: input.assuranceProfile,
      turnIndex: input.turnIndex,
      idMap: map,
    });
    if (!result.ok) {
      console.warn(`[big-brain] syncBbOwmTodosFromHost failed: ${result.reason}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[big-brain] syncBbOwmTodosFromHost error: ${message}`);
  }
}

/** Resolve chat tab → sync host partition into OWM. */
export function syncBbOwmTodosForChatTab(input: {
  chatTabSessionId: string;
  assuranceProfile: AssurancePolicy | string;
  turnIndex?: number;
}): void {
  const ctx = resolveBbOwmContext(input.chatTabSessionId);
  syncBbOwmTodosFromHost({
    owmSessionId: ctx.owmSessionId,
    agentScope: ctx.agentScope,
    assuranceProfile: input.assuranceProfile,
    turnIndex: input.turnIndex,
  });
}
