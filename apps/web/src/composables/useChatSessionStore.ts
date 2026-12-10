import { ref } from "vue";
import type { NcpBenchArm } from "@big-brain/shared";
import {
  chatDb,
  type ChatSessionRecord,
  type StoredChatMessage,
} from "@/db/chat-db";
import { mergeStoredMessageLists } from "@/db/merge-stored-messages";
import {
  cloneStoredMessagesForIdb,
  pruneHollowAssistantShells,
} from "@/lib/chat-message-persist";

const sessions = ref<ChatSessionRecord[]>([]);

/** Last tab the user had open — used when nav links to bare `/chat`. */
let lastActiveChatSessionId: string | null = null;

export function rememberActiveChatSessionId(id: string): void {
  lastActiveChatSessionId = id;
}

/** Session id for Chat nav / `/chat` redirect (last tab if still in Dexie, else most recent). */
export async function resolveChatRouteSessionId(): Promise<string> {
  await refreshSessionList();
  if (
    lastActiveChatSessionId &&
    sessions.value.some((s) => s.id === lastActiveChatSessionId)
  ) {
    return lastActiveChatSessionId;
  }
  return resolveDefaultSessionId();
}

/** Serialize Dexie session mutations (messages vs scopes) to avoid stale read-modify-write overwrites. */
let sessionWriteChain: Promise<void> = Promise.resolve();

function enqueueSessionWrite(job: () => Promise<void>): Promise<void> {
  const next = sessionWriteChain.then(job);
  sessionWriteChain = next.catch(() => {});
  return next;
}

/** Await before page hide / tab switch so the last message write is not clobbered. */
export function flushSessionWrites(): Promise<void> {
  return sessionWriteChain;
}

export type SessionChatScopeSettings = {
  enabledDatasetIds: string[];
  ragEnabled: boolean;
  enabledMcpServerIds?: string[];
  mcpToolsEnabled?: boolean;
  ncpBenchArm?: NcpBenchArm;
};

/** Serialize per-tab RAG/MCP scope writes. */
export function enqueueSessionRagSettings(
  id: string,
  settings: SessionChatScopeSettings,
): Promise<void> {
  return enqueueSessionWrite(() => saveSessionChatScopes(id, settings));
}

/** @deprecated Use flushSessionWrites */
export function flushSessionRagSettings(): Promise<void> {
  return flushSessionWrites();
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
  await enqueueSessionWrite(async () => {
    await chatDb.sessions.add(record);
    await refreshSessionList();
  });
  return record;
}

export async function createDelegatedChatSession(input: {
  title: string;
  delegationId: string;
  parentSessionId: string;
  taskBrief: string;
  childDatasetIds: string[];
  childMcpServerIds: string[];
  ragEnabled: boolean;
}): Promise<ChatSessionRecord> {
  const now = Date.now();
  const userMessage: StoredChatMessage = {
    id: crypto.randomUUID(),
    role: "user",
    content: input.taskBrief,
    createdAt: now,
  };
  const record: ChatSessionRecord = {
    id: crypto.randomUUID(),
    title: input.title.slice(0, 120) || "Delegated task",
    createdAt: now,
    updatedAt: now,
    messages: [userMessage],
    enabledDatasetIds: input.childDatasetIds,
    enabledMcpServerIds: input.childMcpServerIds,
    ragEnabled: input.ragEnabled,
    mcpToolsEnabled: input.childMcpServerIds.length > 0,
    delegationMeta: {
      delegationId: input.delegationId,
      parentSessionId: input.parentSessionId,
      taskBrief: input.taskBrief,
      scopesLocked: true,
    },
  };
  await enqueueSessionWrite(async () => {
    await chatDb.sessions.add(record);
    await refreshSessionList();
  });
  return record;
}

/** Deletes session; returns id to open next (new session if none left). */
export async function deleteSession(id: string): Promise<string> {
  await enqueueSessionWrite(async () => {
    await chatDb.sessions.delete(id);
    await refreshSessionList();
  });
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
  rememberActiveChatSessionId(created.id);
  return created.id;
}

async function saveSessionChatScopes(
  id: string,
  settings: SessionChatScopeSettings,
): Promise<void> {
  const updated = await chatDb.sessions.update(id, {
    enabledDatasetIds: settings.enabledDatasetIds,
    ragEnabled: settings.ragEnabled,
    enabledMcpServerIds: settings.enabledMcpServerIds,
    mcpToolsEnabled: settings.mcpToolsEnabled,
    ncpBenchArm: settings.ncpBenchArm,
    updatedAt: Date.now(),
  });
  if (!updated) return;
  await refreshSessionList();
}

/** Pre-stream assurance_blocked deny (P4 program audit, HA catalog, etc.). */
export async function recordSessionPreTurnAuditFailure(
  sessionId: string,
): Promise<void> {
  await enqueueSessionWrite(async () => {
    const existing = await chatDb.sessions.get(sessionId);
    if (!existing) return;
    const count = (existing.ecanPreTurnAuditFailures ?? 0) + 1;
    await chatDb.sessions.update(sessionId, {
      ecanPreTurnAuditFailures: count,
      updatedAt: Date.now(),
    });
    await refreshSessionList();
  });
}

export async function saveSessionMessages(
  id: string,
  messages: StoredChatMessage[],
): Promise<void> {
  await enqueueSessionWrite(async () => {
    const existing = await chatDb.sessions.get(id);
    if (!existing) return;

    const now = Date.now();
    let title = existing.title;
    if (title === "New chat") {
      const firstUser = messages.find((m) => m.role === "user");
      if (firstUser) title = summarizeTitle(firstUser.content);
    }

    const mergedMessages = cloneStoredMessagesForIdb(
      pruneHollowAssistantShells(
        mergeStoredMessageLists(existing.messages, messages),
      ),
    );

    await chatDb.sessions.update(id, {
      messages: mergedMessages,
      title,
      updatedAt: now,
    });
    await refreshSessionList();
  });
}

export function useChatSessionStore() {
  return {
    sessions,
    refreshSessionList,
    createSession,
    createDelegatedChatSession,
    deleteSession,
    getSession,
    resolveDefaultSessionId,
    resolveChatRouteSessionId,
    rememberActiveChatSessionId,
    saveSessionMessages,
    enqueueSessionRagSettings,
    flushSessionRagSettings,
    flushSessionWrites,
  };
}