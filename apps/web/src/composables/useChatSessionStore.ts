import { ref } from "vue";
import {
  chatDb,
  type ChatSessionRecord,
  type StoredChatMessage,
} from "@/db/chat-db";

const sessions = ref<ChatSessionRecord[]>([]);

let ragSettingsWriteChain: Promise<void> = Promise.resolve();

export type SessionChatScopeSettings = {
  enabledDatasetIds: string[];
  ragEnabled: boolean;
  enabledMcpServerIds?: string[];
  mcpToolsEnabled?: boolean;
};

/** Serialize per-tab RAG/MCP scope writes. */
export function enqueueSessionRagSettings(
  id: string,
  settings: SessionChatScopeSettings,
): Promise<void> {
  const job = ragSettingsWriteChain.then(() => saveSessionChatScopes(id, settings));
  ragSettingsWriteChain = job.catch(() => {});
  return job;
}

export function flushSessionRagSettings(): Promise<void> {
  return ragSettingsWriteChain;
}

function summarizeTitle(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (!t) return "New chat";
  return t.length > 40 ? `${t.slice(0, 37)}…` : t;
}

export async function refreshSessionList(): Promise<void> {
  sessions.value = await chatDb.sessions.orderBy("updatedAt").reverse().toArray();
}

export async function createSession(): Promise<ChatSessionRecord> {
  const now = Date.now();
  const record: ChatSessionRecord = {
    id: crypto.randomUUID(),
    title: "New chat",
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
  await chatDb.sessions.add(record);
  await refreshSessionList();
  return record;
}

/** Deletes session; returns id to open next (new session if none left). */
export async function deleteSession(id: string): Promise<string> {
  await chatDb.sessions.delete(id);
  await refreshSessionList();
  if (sessions.value.length === 0) {
    const created = await createSession();
    return created.id;
  }
  return sessions.value[0]!.id;
}

export async function getSession(id: string): Promise<ChatSessionRecord | undefined> {
  return chatDb.sessions.get(id);
}

export async function resolveDefaultSessionId(): Promise<string> {
  await refreshSessionList();
  if (sessions.value[0]) return sessions.value[0].id;
  const created = await createSession();
  return created.id;
}

async function saveSessionChatScopes(
  id: string,
  settings: SessionChatScopeSettings,
): Promise<void> {
  const existing = await chatDb.sessions.get(id);
  if (!existing) return;
  await chatDb.sessions.put({
    ...existing,
    enabledDatasetIds: settings.enabledDatasetIds,
    ragEnabled: settings.ragEnabled,
    enabledMcpServerIds: settings.enabledMcpServerIds,
    mcpToolsEnabled: settings.mcpToolsEnabled,
    updatedAt: Date.now(),
  });
  await refreshSessionList();
}

export async function saveSessionMessages(
  id: string,
  messages: StoredChatMessage[],
): Promise<void> {
  const existing = await chatDb.sessions.get(id);
  if (!existing) return;

  const now = Date.now();
  let title = existing.title;
  if (title === "New chat") {
    const firstUser = messages.find((m) => m.role === "user");
    if (firstUser) title = summarizeTitle(firstUser.content);
  }

  await chatDb.sessions.put({
    ...existing,
    messages,
    updatedAt: now,
    title,
  });
  await refreshSessionList();
}

export function useChatSessionStore() {
  return {
    sessions,
    refreshSessionList,
    createSession,
    deleteSession,
    getSession,
    resolveDefaultSessionId,
    saveSessionMessages,
    enqueueSessionRagSettings,
    flushSessionRagSettings,
  };
}