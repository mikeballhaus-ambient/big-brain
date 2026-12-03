import {
  splitAssistantEpisodicSnapshot,
  type ChatToolActivityItem,
  type PlaneManifest,
} from "@big-brain/shared";
import type { StoredChatMessage } from "@/db/chat-db";

/** Plain data for IndexedDB (strips Vue proxies; must not throw DataCloneError). */
export function cloneStoredMessagesForIdb(
  messages: StoredChatMessage[],
): StoredChatMessage[] {
  return JSON.parse(JSON.stringify(messages)) as StoredChatMessage[];
}

export type PersistableUiMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt?: number;
  streaming?: boolean;
  planeManifest?: PlaneManifest;
  episodicSnapshotText?: string;
  episodicInBand?: boolean;
  toolActivity?: ChatToolActivityItem[];
  liveToolActivity?: ChatToolActivityItem[];
};

/** Assistant rows with nothing to show after reload (unless explicitly pending). */
export function isHollowAssistantShell(m: StoredChatMessage): boolean {
  if (m.role !== "assistant") return false;
  const hasPayload =
    m.content.trim().length > 0 ||
    m.planeManifest ||
    (m.toolActivity?.length ?? 0) > 0;
  if (hasPayload) return false;
  return m.pendingReply !== true;
}

export function pruneHollowAssistantShells(
  messages: StoredChatMessage[],
): StoredChatMessage[] {
  return messages.filter((m) => !isHollowAssistantShell(m));
}

function assistantHasPersistablePayload(m: PersistableUiMessage): boolean {
  const tools = (m.toolActivity?.length ?? 0) + (m.liveToolActivity?.length ?? 0);
  return (
    m.content.trim().length > 0 ||
    !!m.planeManifest ||
    tools > 0
  );
}

/**
 * Dexie snapshot for this tab. Omits empty in-flight assistant stubs so a debounced
 * write cannot replace a completed turn after refresh.
 */
export function buildPersistableMessages(
  messages: PersistableUiMessage[],
): StoredChatMessage[] {
  return messages
    .filter((m) => {
      if (m.role === "assistant") {
        return assistantHasPersistablePayload(m);
      }
      if (m.role === "system") return m.content.trim().length > 0;
      return !(m.streaming && !m.content);
    })
    .map((m) => ({
      id: m.id,
      role: m.role,
      content:
        m.role === "assistant"
          ? splitAssistantEpisodicSnapshot(m.content).publicText
          : m.content,
      createdAt: m.createdAt ?? Date.now(),
      planeManifest: m.planeManifest,
      episodicSnapshotText:
        m.episodicSnapshotText ??
        m.planeManifest?.owmCommit?.episodicSnapshotText,
      episodicInBand:
        m.episodicInBand ?? m.planeManifest?.owmCommit?.episodicInBand,
      toolActivity: m.toolActivity ?? m.liveToolActivity,
      pendingReply:
        m.role === "assistant" &&
        Boolean(m.streaming && assistantHasPersistablePayload(m)),
    }));
}