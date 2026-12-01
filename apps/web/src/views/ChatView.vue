<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import type {
  ChatMessage,
  ChatRagFootnote,
  ChatToolActivityItem,
  EcanEffectiveConfig,
  NcpBenchArm,
  PlaneManifest,
} from "@big-brain/shared";
import ChatMessageBody from "@/components/ChatMessageBody.vue";
import Button from "primevue/button";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import ChatKnowledgeAccordion from "@/components/ChatKnowledgeAccordion.vue";
import ChatMcpToolsAccordion from "@/components/ChatMcpToolsAccordion.vue";
import ChatToolActivity from "@/components/ChatToolActivity.vue";
import ChatCognitionOffload from "@/components/ChatCognitionOffload.vue";
import ChatEpisodicToggle from "@/components/ChatEpisodicToggle.vue";
import ChatEcanIndicatorChips from "@/components/ChatEcanIndicatorChips.vue";
import { fetchMcpServers } from "@/api/mcp-servers";
import ChatSessionTabs from "@/components/ChatSessionTabs.vue";
import ChatEcanBenchPanel from "@/components/ChatEcanBenchPanel.vue";
import ChatSessionTodos from "@/components/ChatSessionTodos.vue";
import ChatDelegationBanner from "@/components/ChatDelegationBanner.vue";
import ChatDelegationJudgeHoldBanner from "@/components/ChatDelegationJudgeHoldBanner.vue";
import ChatSessionJudgeHoldBanner from "@/components/ChatSessionJudgeHoldBanner.vue";
import { bindSessionDelegation } from "@/api/session-delegations";
import { useDelegationWs } from "@/composables/useDelegationWs";
import { streamChat } from "@/api/chat";
import { fetchEcanEffective } from "@/api/ecan";
import { fetchCompanionSummary } from "@/api/companion";
import type { AttachedDatasetSummary, McpServerConfig } from "@big-brain/shared";
import type { ChatSessionRecord } from "@/db/chat-db";
import {
  activeChatStreams,
  appendActiveChatStreamToken,
  finishActiveChatStream,
  getActiveChatStream,
  startActiveChatStream,
} from "@/composables/chat-stream-activity";
import {
  createSession,
  createDelegatedChatSession,
  deleteSession,
  getSession,
  refreshSessionList,
  resolveDefaultSessionId,
  enqueueSessionRagSettings,
  flushSessionRagSettings,
  recordSessionPreTurnAuditFailure,
  saveSessionMessages,
  useChatSessionStore,
} from "@/composables/useChatSessionStore";
import { turnSavingsOptionsForMessage } from "@/lib/ecan-session-indicators";
import { useServerProcessingActive } from "@/composables/useServerProcessingActive";
import { useRuntimeStore } from "@/stores/runtime";

type UiMessage = ChatMessage & {
  id: string;
  streaming?: boolean;
  createdAt?: number;
  /** Dataset names that contributed RAG chunks this turn. */
  ragDatasetNames?: string[];
  ragFootnote?: ChatRagFootnote;
  toolActivity?: ChatToolActivityItem[];
  /** Live tool rows while the agent loop is running. */
  liveToolActivity?: ChatToolActivityItem[];
  planeManifest?: PlaneManifest;
};

const router = useRouter();
const route = useRoute();
const { sessions } = useChatSessionStore();
const { serverProcessingActive, chatSendBlockReason } = useServerProcessingActive();
const runtimeStore = useRuntimeStore();

const activeSessionId = computed(
  () => route.params.sessionId as string | undefined,
);

const draft = ref("");
const messages = ref<UiMessage[]>([]);
const error = ref<string | null>(null);
const sending = ref(false);
const threadRef = ref<HTMLElement | null>(null);
const chatPanelRef = ref<HTMLElement | null>(null);
const streamAbort = ref<AbortController | null>(null);
let persistDebounce: ReturnType<typeof setTimeout> | null = null;
const canSend = computed(
  () =>
    draft.value.trim().length > 0 &&
    !sending.value &&
    !serverProcessingActive.value &&
    !!activeSessionId.value,
);

const attachedDatasets = ref<AttachedDatasetSummary[]>([]);
const knowledgeLoading = ref(false);
const enabledDatasetIds = ref<string[]>([]);
const ragEnabled = ref(true);
const mcpServers = ref<McpServerConfig[]>([]);
const mcpLoading = ref(false);
const enabledMcpServerIds = ref<string[]>([]);
const mcpToolsEnabled = ref(true);
const ecanEffective = ref<EcanEffectiveConfig | null>(null);
const todoRefreshToken = ref(0);
const ncpBenchArm = ref<NcpBenchArm>("ecan");
const activeSessionRecord = ref<
  import("@/db/chat-db").ChatSessionRecord | undefined
>();
const pendingDelegatedBrief = ref<string | null>(null);
const delegationNotice = ref<string | null>(null);
const delegationHoldRefreshKey = ref(0);
const sessionJudgeHoldRefreshKey = ref(0);
/** Avoid writing the previous tab's scope onto a tab before load finishes. */
const scopesLoadedForSessionId = ref<string | null>(null);

function resolveEnabledDatasetIds(
  attachedIds: string[],
  stored: string[] | undefined,
): string[] {
  if (stored === undefined) return [...attachedIds];
  const attached = new Set(attachedIds);
  return stored.filter((id) => attached.has(id));
}

function resolveEnabledMcpServerIds(
  availableIds: string[],
  stored: string[] | undefined,
  newTab: boolean,
): string[] {
  const allowed = new Set(availableIds);
  const pick = (ids: string[]) => ids.filter((id) => allowed.has(id));
  const unset =
    stored === undefined || (newTab && stored.length === 0);
  if (unset) return pick(availableIds);
  return pick(stored);
}

async function loadChatScopesForSession(sessionId: string) {
  scopesLoadedForSessionId.value = null;
  knowledgeLoading.value = true;
  mcpLoading.value = true;
  try {
    const [summary, allMcp, session] = await Promise.all([
      fetchCompanionSummary(),
      fetchMcpServers(),
      getSession(sessionId),
    ]);
    attachedDatasets.value = summary.datasets;
    const attachedIds = summary.datasets.map((d) => d.id);
    enabledDatasetIds.value = resolveEnabledDatasetIds(
      attachedIds,
      session?.enabledDatasetIds,
    );
    ragEnabled.value = session?.ragEnabled !== false;

    mcpServers.value = allMcp.filter((s) => s.enabled);
    const mcpAvailableIds = mcpServers.value.map((s) => s.id);
    const newTab = (session?.messages.length ?? 0) === 0;
    enabledMcpServerIds.value = resolveEnabledMcpServerIds(
      mcpAvailableIds,
      session?.enabledMcpServerIds,
      newTab,
    );
    mcpToolsEnabled.value = session?.mcpToolsEnabled !== false;
    activeSessionRecord.value = session;
    if (session?.ncpBenchArm) {
      ncpBenchArm.value = session.ncpBenchArm;
    }
    scopesLoadedForSessionId.value = sessionId;
    const needsScopePersist =
      session &&
      (session.enabledMcpServerIds === undefined ||
        (newTab && session.enabledMcpServerIds.length === 0));
    if (needsScopePersist) {
      persistChatScopesForSession(sessionId);
    }
  } catch {
    attachedDatasets.value = [];
    mcpServers.value = [];
    enabledMcpServerIds.value = [];
  } finally {
    knowledgeLoading.value = false;
    mcpLoading.value = false;
  }
}

function persistChatScopesForSession(sessionId: string) {
  if (scopesLoadedForSessionId.value !== sessionId) return;
  void enqueueSessionRagSettings(sessionId, {
    enabledDatasetIds: [...enabledDatasetIds.value],
    ragEnabled: ragEnabled.value,
    enabledMcpServerIds: [...enabledMcpServerIds.value],
    mcpToolsEnabled: mcpToolsEnabled.value,
    ncpBenchArm: ncpBenchArm.value,
  });
}

function onNcpBenchArm(arm: NcpBenchArm) {
  const sessionId = activeSessionId.value;
  ncpBenchArm.value = arm;
  if (sessionId) persistChatScopesForSession(sessionId);
}

function onEnabledDatasetIds(ids: string[]) {
  const sessionId = activeSessionId.value;
  enabledDatasetIds.value = ids;
  if (sessionId) persistChatScopesForSession(sessionId);
}

function onRagEnabled(on: boolean) {
  const sessionId = activeSessionId.value;
  ragEnabled.value = on;
  if (sessionId) persistChatScopesForSession(sessionId);
}

function onEnabledMcpServerIds(ids: string[]) {
  const sessionId = activeSessionId.value;
  enabledMcpServerIds.value = ids;
  if (sessionId) persistChatScopesForSession(sessionId);
}

function onMcpToolsEnabled(on: boolean) {
  const sessionId = activeSessionId.value;
  mcpToolsEnabled.value = on;
  if (sessionId) persistChatScopesForSession(sessionId);
}

function scrollThreadToBottom() {
  nextTick(() => {
    const el = threadRef.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

async function loadMessages(sessionId: string) {
  const session = await getSession(sessionId);
  if (!session) {
    const fallback = await resolveDefaultSessionId();
    await router.replace({
      name: "chat-session",
      params: { sessionId: fallback },
    });
    return;
  }
  messages.value = session.messages.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    createdAt: m.createdAt,
    planeManifest: m.planeManifest,
    streaming: false,
  }));
  mergeActiveStreamIntoUi(sessionId);
  const active = getActiveChatStream(sessionId);
  sending.value = !!active;
  error.value = null;
  draft.value = "";
  scrollThreadToBottom();
  queueDelegatedChildReply(session);
}

/** Child tab: user instruction is pre-seeded; stream assistant when no reply yet. */
function queueDelegatedChildReply(session: ChatSessionRecord) {
  const brief = session.delegationMeta?.taskBrief?.trim();
  if (!brief) return;
  const hasAssistant = session.messages.some(
    (m) => m.role === "assistant" && m.content.trim().length > 0,
  );
  if (hasAssistant || sending.value) return;
  pendingDelegatedBrief.value = brief;
}

async function persistMessages() {
  const sessionId = activeSessionId.value;
  if (!sessionId) return;
  const stored = messages.value
    .filter((m) => !(m.streaming && !m.content))
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt ?? Date.now(),
      planeManifest: m.planeManifest,
    }));
  await saveSessionMessages(sessionId, stored);
}

function clearPersistDebounce() {
  if (persistDebounce) {
    clearTimeout(persistDebounce);
    persistDebounce = null;
  }
}

/** Save partial streams while navigating away mid-reply. */
function schedulePersistMessages() {
  clearPersistDebounce();
  persistDebounce = setTimeout(() => {
    persistDebounce = null;
    void persistMessages();
  }, 400);
}

async function flushPersistMessages() {
  clearPersistDebounce();
  await persistMessages();
}

function mergeActiveStreamIntoUi(sessionId: string) {
  const active = getActiveChatStream(sessionId);
  if (!active) return;
  const existing = messages.value.find((m) => m.id === active.assistantId);
  if (existing) {
    existing.content = active.content;
    existing.streaming = true;
  } else {
    messages.value.push({
      id: active.assistantId,
      role: "assistant",
      content: active.content,
      createdAt: Date.now(),
      streaming: true,
    });
  }
}

async function bootstrapRoute() {
  await refreshSessionList();
  if (!activeSessionId.value) {
    const id = await resolveDefaultSessionId();
    await router.replace({ name: "chat-session", params: { sessionId: id } });
  }
  if (activeSessionId.value) {
    await flushSessionRagSettings();
    await loadChatScopesForSession(activeSessionId.value);
    await loadMessages(activeSessionId.value);
  }
}

async function onSelectSession(sessionId: string) {
  if (sessionId === activeSessionId.value) return;
  await router.push({ name: "chat-session", params: { sessionId } });
}

async function onAddSession() {
  const session = await createSession();
  try {
    const [summary, allMcp] = await Promise.all([
      fetchCompanionSummary(),
      fetchMcpServers(),
    ]);
    const mcpAvailableIds = allMcp.filter((s) => s.enabled).map((s) => s.id);
    await enqueueSessionRagSettings(session.id, {
      enabledDatasetIds: summary.datasets.map((d) => d.id),
      ragEnabled: true,
      enabledMcpServerIds: mcpAvailableIds,
      mcpToolsEnabled: true,
      ncpBenchArm: ncpBenchArm.value,
    });
    await flushSessionRagSettings();
  } catch {
    // loadChatScopesForSession will apply defaults after navigation
  }
  await router.push({ name: "chat-session", params: { sessionId: session.id } });
}

async function onCloseSession(sessionId: string) {
  const nextId = await deleteSession(sessionId);
  if (sessionId === activeSessionId.value) {
    await router.replace({ name: "chat-session", params: { sessionId: nextId } });
  }
}

async function send(
  messageText?: string,
  options?: { skipUserBubble?: boolean },
) {
  const text = (messageText ?? draft.value).trim();
  if (!text || sending.value || !activeSessionId.value) return;

  error.value = null;
  sending.value = true;
  if (!messageText) draft.value = "";

  const now = Date.now();
  const hasMatchingUser =
    options?.skipUserBubble &&
    messages.value.some((m) => m.role === "user" && m.content === text);
  if (!hasMatchingUser) {
    messages.value.push({
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      createdAt: now,
    });
    await persistMessages();
  }

  const assistantId = crypto.randomUUID();
  const sessionId = activeSessionId.value;
  if (sessionId) startActiveChatStream(sessionId, assistantId);
  messages.value.push({
    id: assistantId,
    role: "assistant",
    content: "",
    createdAt: now,
    streaming: true,
  });
  scrollThreadToBottom();

  const apiMessages: ChatMessage[] = messages.value
    .filter((m) => m.id !== assistantId)
    .map(({ role, content }) => ({ role, content }));

  if (sessionId) {
    persistChatScopesForSession(sessionId);
    await flushSessionRagSettings();
  }
  const datasetIdsForTurn = [...enabledDatasetIds.value];
  const useRagForTurn = ragEnabled.value && datasetIdsForTurn.length > 0;
  const mcpIdsForTurn = [...enabledMcpServerIds.value];
  const useToolsForTurn =
    mcpToolsEnabled.value && mcpIdsForTurn.length > 0;

  const benchArmForTurn =
    ecanEffective.value?.ncpBenchmarkMode &&
    !ecanEffective.value.chatApplyDefaultBenchArm
      ? ncpBenchArm.value
      : undefined;

  streamAbort.value?.abort();
  const controller = new AbortController();
  streamAbort.value = controller;

  let ragDatasetNamesForTurn: string[] = [];
  const liveToolActivity: ChatToolActivityItem[] = [];

  try {
    const streamResult = await streamChat(
      apiMessages,
      (event) => {
        if (event.type === "token") {
          const row = messages.value.find((m) => m.id === assistantId);
          if (row) row.content += event.delta;
          if (sessionId) appendActiveChatStreamToken(sessionId, event.delta);
          schedulePersistMessages();
          scrollThreadToBottom();
        } else if (event.type === "rag_hits") {
          const names = [
            ...new Set(event.hits.map((h) => h.datasetName).filter(Boolean)),
          ];
          if (names.length) ragDatasetNamesForTurn = names;
        } else if (event.type === "tool_call_start") {
          const row = messages.value.find((m) => m.id === assistantId);
          if (row) {
            liveToolActivity.push({
              toolCallId: event.toolCallId,
              toolName: event.toolName,
              serverName: event.serverName,
              ok: true,
              resultPreview:
                event.argumentsPreview
                  ? `Calling… ${event.argumentsPreview}`
                  : "Calling…",
            });
            row.liveToolActivity = [...liveToolActivity];
          }
        } else if (event.type === "tool_call_done") {
          const row = messages.value.find((m) => m.id === assistantId);
          const idx = liveToolActivity.findIndex(
            (t) => t.toolCallId === event.toolCallId,
          );
          const entry: ChatToolActivityItem = {
            toolCallId: event.toolCallId,
            toolName: event.toolName,
            serverName: event.serverName,
            ok: event.ok,
            resultPreview: event.resultPreview,
            durationMs: event.durationMs,
          };
          if (idx >= 0) liveToolActivity[idx] = entry;
          else liveToolActivity.push(entry);
          if (row) row.liveToolActivity = [...liveToolActivity];
        } else if (event.type === "tool_error") {
          const row = messages.value.find((m) => m.id === assistantId);
          if (row) {
            liveToolActivity.push({
              toolCallId: event.toolCallId ?? crypto.randomUUID(),
              toolName: event.toolName ?? "tool",
              ok: false,
              resultPreview: event.message,
            });
            row.liveToolActivity = [...liveToolActivity];
          }
        } else if (event.type === "done") {
          const row = messages.value.find((m) => m.id === assistantId);
          if (row) {
            row.content = event.assistantMessage.content;
            row.streaming = false;
            const fromDone =
              event.ragHits?.map((h) => h.datasetName).filter(Boolean) ?? [];
            const merged = [...new Set([...ragDatasetNamesForTurn, ...fromDone])];
            row.ragDatasetNames = merged.length ? merged : undefined;
            row.ragFootnote = event.ragFootnote;
            row.toolActivity =
              event.toolActivity?.length
                ? event.toolActivity
                : liveToolActivity.length
                  ? [...liveToolActivity]
                  : undefined;
            row.liveToolActivity = undefined;
            row.planeManifest = event.planeManifest;
          }
        } else if (event.type === "error") {
          error.value = event.message;
          messages.value = messages.value.filter((m) => m.id !== assistantId);
          if (sessionId) finishActiveChatStream(sessionId);
        }
      },
      controller.signal,
      {
        useRag: useRagForTurn,
        datasetIds: datasetIdsForTurn,
        mcpServerIds: mcpIdsForTurn,
        useTools: useToolsForTurn,
        ecanSessionId: sessionId,
        ncpBenchArm: benchArmForTurn,
      },
    );
    if (streamResult.httpStatus === 400 && sessionId) {
      await recordSessionPreTurnAuditFailure(sessionId);
    }
  } catch (e) {
    if ((e as Error).name !== "AbortError") {
      error.value = e instanceof Error ? e.message : "Send failed";
      messages.value = messages.value.filter((m) => m.id !== assistantId);
      if (sessionId) finishActiveChatStream(sessionId);
    }
  } finally {
    if (sessionId) finishActiveChatStream(sessionId);
    const row = messages.value.find((m) => m.id === assistantId);
    if (row) row.streaming = false;
    sending.value = false;
    streamAbort.value = null;
    todoRefreshToken.value += 1;
    await flushPersistMessages();
    scrollThreadToBottom();
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    void send();
  }
}

const scopesLocked = computed(
  () => activeSessionRecord.value?.delegationMeta?.scopesLocked === true,
);

function storedMessagesForIndicators(): import("@/db/chat-db").StoredChatMessage[] {
  return messages.value
    .filter((m) => !(m.streaming && !m.content))
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt ?? Date.now(),
      planeManifest: m.planeManifest,
    }));
}

function savingsOptionsFor(msg: UiMessage) {
  return turnSavingsOptionsForMessage(storedMessagesForIndicators(), {
    id: msg.id,
    role: msg.role,
    content: msg.content,
    createdAt: msg.createdAt ?? Date.now(),
    planeManifest: msg.planeManifest,
  });
}

useDelegationWs(
  async (payload) => {
    try {
      const child = await createDelegatedChatSession({
        title: payload.title,
        delegationId: payload.delegationId,
        parentSessionId: payload.parentSessionId,
        taskBrief: payload.taskBrief,
        childDatasetIds: payload.childDatasetIds ?? [],
        childMcpServerIds: payload.childMcpServerIds ?? [],
        ragEnabled: payload.ragEnabled !== false,
      });
      await bindSessionDelegation(payload.delegationId, child.id);
      await refreshSessionList();
      pendingDelegatedBrief.value = payload.taskBrief;
      await router.push({
        name: "chat-session",
        params: { sessionId: child.id },
      });
      await loadMessages(child.id);
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Delegation tab failed";
    }
  },
  async (payload) => {
    const parentSessionId =
      typeof payload.parentSessionId === "string"
        ? payload.parentSessionId
        : undefined;
    const childSessionId =
      typeof payload.childSessionId === "string"
        ? payload.childSessionId
        : undefined;
    const delegationId =
      typeof payload.delegationId === "string"
        ? payload.delegationId
        : undefined;
    if (!parentSessionId) return;

    const currentId = activeSessionId.value;
    const current = currentId ? await getSession(currentId) : undefined;
    const onDelegatingTab =
      currentId === childSessionId ||
      (delegationId &&
        current?.delegationMeta?.delegationId === delegationId);

    if (!onDelegatingTab) return;

    const summary =
      typeof payload.resultSummary === "string"
        ? payload.resultSummary.slice(0, 280)
        : "";
    delegationNotice.value = summary
      ? `Sub-agent finished: ${summary}`
      : "Sub-agent finished — switched to parent tab.";

    await refreshSessionList();
    await router.push({
      name: "chat-session",
      params: { sessionId: parentSessionId },
    });
    await loadMessages(parentSessionId);
  },
  () => {
    delegationHoldRefreshKey.value += 1;
  },
  () => {
    sessionJudgeHoldRefreshKey.value += 1;
  },
);

watch(
  () =>
    [
      activeSessionId.value,
      pendingDelegatedBrief.value,
      messages.value.map((m) => `${m.role}:${m.content.length}`).join("|"),
    ] as const,
  async ([sessionId, brief]) => {
    if (!sessionId || !brief || sending.value) return;
    const hasAssistant = messages.value.some(
      (m) => m.role === "assistant" && m.content.trim().length > 0,
    );
    if (hasAssistant) {
      pendingDelegatedBrief.value = null;
      return;
    }
    const briefText = brief;
    pendingDelegatedBrief.value = null;
    await nextTick();
    await send(briefText, { skipUserBubble: true });
  },
);

let statusPoll: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  void runtimeStore.refreshProbedStatus();
  void fetchEcanEffective().then((e) => {
    ecanEffective.value = e;
    if (e?.defaultNcpBenchArm) ncpBenchArm.value = e.defaultNcpBenchArm;
  });
  void bootstrapRoute();
  statusPoll = setInterval(() => {
    if (serverProcessingActive.value) void runtimeStore.refreshProbedStatus();
  }, 5000);
});

onUnmounted(() => {
  if (statusPoll) clearInterval(statusPoll);
  const sessionId = activeSessionId.value;
  if (sessionId) {
    persistChatScopesForSession(sessionId);
  }
  void flushSessionRagSettings();
  void flushPersistMessages();
});

watch(
  () => {
    const sessionId = activeSessionId.value;
    if (!sessionId) return null;
    const stream = activeChatStreams[sessionId];
    return stream ? { id: stream.assistantId, len: stream.content.length } : null;
  },
  (stream) => {
    const sessionId = activeSessionId.value;
    if (!sessionId) return;
    if (stream) {
      mergeActiveStreamIntoUi(sessionId);
      sending.value = true;
      scrollThreadToBottom();
    } else {
      sending.value = false;
      for (const m of messages.value) {
        if (m.streaming) m.streaming = false;
      }
    }
  },
);

watch(activeSessionId, async (sessionId, previous) => {
  if (!sessionId || sessionId === previous) return;
  streamAbort.value?.abort();
  streamAbort.value = null;
  sending.value = false;
  await flushSessionRagSettings();
  await refreshSessionList();
  await loadChatScopesForSession(sessionId);
  await loadMessages(sessionId);
});
</script>

<template>
  <div class="flex h-[calc(100vh-7.5rem)] max-w-3xl flex-col gap-3">
    <ChatSessionTabs
      :sessions="sessions"
      :active-id="activeSessionId"
      :ncp-benchmark-mode="ecanEffective?.ncpBenchmarkMode === true"
      @select="onSelectSession"
      @add="onAddSession"
      @close="onCloseSession"
    />

    <Message
      v-if="delegationNotice"
      severity="success"
      class="w-full"
      @close="delegationNotice = null"
    >
      {{ delegationNotice }}
    </Message>
    <Message v-if="error" severity="error" :closable="false" class="w-full">
      {{ error }}
    </Message>

    <div
      ref="chatPanelRef"
      class="relative flex min-h-0 flex-1 flex-col gap-0"
    >
      <div
        v-if="attachedDatasets.length > 0 || mcpServers.length > 0"
        class="mb-3 flex w-full flex-wrap gap-3"
      >
        <ChatKnowledgeAccordion
          :datasets="attachedDatasets"
          :enabled-dataset-ids="enabledDatasetIds"
          :rag-enabled="ragEnabled"
          :loading="knowledgeLoading"
          :overlay-to="chatPanelRef"
          @update:enabled-dataset-ids="onEnabledDatasetIds"
          @update:rag-enabled="onRagEnabled"
        />

        <ChatMcpToolsAccordion
          :servers="mcpServers"
          :enabled-mcp-server-ids="enabledMcpServerIds"
          :mcp-tools-enabled="mcpToolsEnabled"
          :loading="mcpLoading"
          :overlay-to="chatPanelRef"
          @update:enabled-mcp-server-ids="onEnabledMcpServerIds"
          @update:mcp-tools-enabled="onMcpToolsEnabled"
        />
      </div>

      <div
        v-if="activeSessionId"
        class="mb-3 flex w-full flex-wrap gap-3"
      >
        <ChatEcanBenchPanel
          :effective="ecanEffective"
          :model-value="ncpBenchArm"
          :overlay-to="chatPanelRef"
          @update:model-value="onNcpBenchArm"
        />

        <ChatSessionTodos
          :session-id="activeSessionId"
          :refresh-token="todoRefreshToken"
          :overlay-to="chatPanelRef"
        />
      </div>

      <ChatDelegationBanner :session="activeSessionRecord" />
      <ChatSessionJudgeHoldBanner
        v-if="activeSessionId && ecanEffective?.ecanReference"
        :key="sessionJudgeHoldRefreshKey"
        :session-id="activeSessionId"
        @resolved="sessionJudgeHoldRefreshKey += 1"
      />
      <ChatDelegationJudgeHoldBanner
        v-if="activeSessionId && !activeSessionRecord?.delegationMeta"
        :key="delegationHoldRefreshKey"
        :parent-session-id="activeSessionId"
        @resolved="delegationHoldRefreshKey += 1"
      />

      <div class="flex min-h-0 flex-1 flex-col gap-3">
    <div
      ref="threadRef"
      class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-border border border-surface bg-surface-0 p-4 dark:border-surface-600 dark:bg-surface-900"
    >
      <p
        v-if="messages.length === 0"
        class="m-0 text-center text-sm text-muted-color"
      >
        Say hello — answers stream from your local chat model.
      </p>
      <div
        v-for="msg in messages"
        :key="msg.id"
        class="flex"
        :class="msg.role === 'user' ? 'justify-end' : 'justify-start'"
      >
        <div
          class="max-w-[85%] rounded-border px-3 py-2 text-sm whitespace-pre-wrap"
          :class="
            msg.role === 'user'
              ? 'bg-primary text-primary-contrast'
              : 'border border-surface bg-surface-50 text-color dark:border-surface-600 dark:bg-surface-800'
          "
        >
          <span
            v-if="msg.streaming && !msg.content"
            class="bb-typing-ellipsis text-muted-color"
            role="status"
            aria-live="polite"
            aria-label="Agent is typing"
          >
            <span class="bb-typing-dot" aria-hidden="true">.</span>
            <span class="bb-typing-dot" aria-hidden="true">.</span>
            <span class="bb-typing-dot" aria-hidden="true">.</span>
          </span>
          <template v-else>
            <ChatMessageBody
              v-if="msg.role === 'assistant'"
              :content="msg.content"
            />
            <template v-else>{{ msg.content }}</template>
            <span
              v-if="msg.streaming"
              class="bb-typing-cursor ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-current align-middle"
              aria-hidden="true"
            />
          </template>
          <ChatToolActivity
            v-if="msg.role === 'assistant' && (msg.toolActivity?.length || msg.liveToolActivity?.length)"
            :activity="msg.liveToolActivity ?? msg.toolActivity ?? []"
          />
          <ChatCognitionOffload
            v-if="msg.role === 'assistant' && msg.planeManifest && !msg.streaming"
            :manifest="msg.planeManifest"
          />
          <ChatEpisodicToggle
            v-if="
              msg.role === 'assistant' &&
              msg.planeManifest?.owmCommit?.episodicSnapshotText &&
              !msg.streaming
            "
            :owm-commit="msg.planeManifest?.owmCommit"
          />
          <ChatEcanIndicatorChips
            v-if="msg.role === 'assistant' && msg.planeManifest && !msg.streaming"
            :manifest="msg.planeManifest"
            :ecan-reference-enabled="ecanEffective?.ecanReference"
            :delegation-scopes-locked="scopesLocked"
            :ncp-benchmark-mode="ecanEffective?.ncpBenchmarkMode === true"
            :savings-options="savingsOptionsFor(msg)"
          />
          <p
            v-if="msg.role === 'assistant' && msg.ragFootnote?.attempted && !msg.streaming"
            class="m-0 mt-2 border-t border-surface pt-2 text-xs text-muted-color dark:border-surface-600"
          >
            <template v-if="msg.ragDatasetNames?.length">
              Excerpts from: {{ msg.ragDatasetNames.join(", ") }}
            </template>
            <template v-else-if="msg.ragFootnote.retrievalFailed">
              Excerpts from: retrieval failed (searched
              {{ msg.ragFootnote.searchedDatasetNames.join(", ") }})
              <span v-if="msg.ragFootnote.retrievalErrorHint" class="block mt-1">
                {{ msg.ragFootnote.retrievalErrorHint }}
              </span>
            </template>
            <template v-else>
              Excerpts from: no chunks matched (searched
              {{ msg.ragFootnote.searchedDatasetNames.join(", ") }})
            </template>
          </p>
        </div>
      </div>
    </div>

    <Message
      v-if="chatSendBlockReason && draft.trim()"
      severity="warn"
      :closable="false"
      class="w-full"
    >
      {{ chatSendBlockReason }}
    </Message>

    <div class="flex gap-2">
      <Textarea
        v-model="draft"
        class="flex-1"
        rows="2"
        auto-resize
        placeholder="Message your agent…"
        :disabled="sending"
        @keydown="onKeydown"
      />
      <Button
        label="Send"
        class="shrink-0 self-end"
        :disabled="!canSend"
        :loading="sending"
        @click="send"
      >
        <template #icon>
          <FaIcon :icon="faPaperPlane" class="bb-menu-fa-icon" />
        </template>
      </Button>
    </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bb-typing-ellipsis {
  display: inline-flex;
  gap: 0.15em;
  font-size: 1.25rem;
  line-height: 1;
  letter-spacing: 0.05em;
}

.bb-typing-dot {
  display: inline-block;
  animation: bb-typing-pulse 1.2s ease-in-out infinite;
}

.bb-typing-dot:nth-child(2) {
  animation-delay: 0.15s;
}

.bb-typing-dot:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes bb-typing-pulse {
  0%,
  60%,
  100% {
    opacity: 0.25;
    transform: translateY(0);
  }
  30% {
    opacity: 1;
    transform: translateY(-2px);
  }
}
</style>