import type { SessionDelegation, SessionDelegationRequest } from "@big-brain/shared";
import { broadcast } from "../ws/hub.js";
import { createSessionDelegation } from "../session-delegation-store.js";

export function createDelegationAndNotify(
  normalized: SessionDelegationRequest,
): SessionDelegation {
  const delegation = createSessionDelegation(normalized);
  broadcast("system", "delegation.tab_requested", {
    delegationId: delegation.id,
    parentSessionId: delegation.parentSessionId,
    title: delegation.title,
    taskBrief: delegation.taskBrief,
    childDatasetIds: delegation.childDatasetIds,
    childMcpServerIds: delegation.childMcpServerIds,
    ragEnabled: delegation.ragEnabled,
    maxChildTurns: delegation.maxChildTurns,
    todoId: delegation.todoId,
  });
  return delegation;
}