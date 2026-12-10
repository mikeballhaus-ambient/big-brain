/**
 * Map chat-tab session ids → OWM (sessionId, agentScope) partitions.
 * Parent tabs: owmSessionId = tab id, agentScope = companion.
 * Child delegation tabs: owmSessionId = parentSessionId, agentScope = delegate.<delegationId>.
 */
import {
  OWM_DEFAULT_AGENT_SCOPE,
  resolveOwmAgentScope,
} from "@big-brain/shared";
import { getActiveChildDelegation } from "../session-delegation-store.js";

export type BbOwmContext = {
  /** Canonical OWM session row key (parent for child tabs). */
  owmSessionId: string;
  /** Agent partition within the OWM session. */
  agentScope: string;
  /** Dexie / chat tab id (URL / MCP inject). */
  chatTabSessionId: string;
  /** Delegation id when this tab is an active child. */
  delegationId?: string;
};

export function bbDelegateAgentScope(delegationId: string): string {
  return `delegate.${delegationId}`;
}

/**
 * Resolve OWM partition for a chat tab. Always pass the tab UUID from the client.
 */
export function resolveBbOwmContext(chatTabSessionId: string): BbOwmContext {
  const tab = chatTabSessionId.trim();
  if (!tab) {
    return {
      owmSessionId: tab,
      agentScope: OWM_DEFAULT_AGENT_SCOPE,
      chatTabSessionId: tab,
    };
  }

  const child = getActiveChildDelegation(tab);
  if (child && child.childSessionId === tab) {
    return {
      owmSessionId: child.parentSessionId,
      agentScope: resolveOwmAgentScope(bbDelegateAgentScope(child.id)),
      chatTabSessionId: tab,
      delegationId: child.id,
    };
  }

  return {
    owmSessionId: tab,
    agentScope: OWM_DEFAULT_AGENT_SCOPE,
    chatTabSessionId: tab,
  };
}

export function bbOwmSyncMapKey(owmSessionId: string, agentScope: string): string {
  return `${owmSessionId}::${resolveOwmAgentScope(agentScope)}`;
}
