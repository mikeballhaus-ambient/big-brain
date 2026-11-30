<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import type {
  ChatMessage,
  ChatRagFootnote,
  ChatToolActivityItem,
} from "@big-brain/shared";
import ChatMessageBody from "@/components/ChatMessageBody.vue";
import Button from "primevue/button";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import ChatKnowledgeAccordion from "@/components/ChatKnowledgeAccordion.vue";
import ChatMcpToolsAccordion from "@/components/ChatMcpToolsAccordion.vue";
import ChatToolActivity from "@/components/ChatToolActivity.vue";
import { fetchMcpServers } from "@/api/mcp-servers";
import ChatSessionTabs from "@/components/ChatSessionTabs.vue";
import { streamChat } from "@/api/chat";
import { fetchCompanionSummary } from "@/api/companion";
import type { AttachedDatasetSummary, McpServerConfig } from "@big-brain/shared";
import {
  activeChatStreams,
  appendActiveChatStreamToken,
  finishActiveChatStream,
  getActiveChatStream,
  startActiveChatStream,
} from "@/composables/chat-stream-activity";
import {
  createSession,
  deleteSession,
  getSession,
  refreshSessionList,
  resolveDefaultSessionId,
  enqueueSessionRagSettings,
  flushSessionRagSettings,
  saveSessionMessages,
  useChatSessionStore,
} from "@/composables/useChatSessionStore";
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
  companionDefaults?: string[],
): string[] {
  const allowed = new Set(availableIds);
  const pick = (ids: string[]) => ids.filter((id) => allowed.has(id));
  if (stored !== undefined) return pick(stored);
  if (companionDefaults?.length) return pick(companionDefaults);
  return pick(availableIds);
}

async function loadChatScopesForSession(sessionId: string) {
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
    enabledMcpServerIds.value = resolveEnabledMcpServerIds(
      mcpAvailableIds,
      session?.enabledMcpServerIds,
      summary.companion.defaultMcpServerIds,
    );
    mcpToolsEnabled.value = session?.mcpToolsEnabled !== false;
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
  void enqueueSessionRagSettings(sessionId, {
    enabledDatasetIds: [...enabledDatasetIds.value],
    ragEnabled: ragEnabled.value,
    enabledMcpServerIds: [...enabledMcpServerIds.value],
    mcpToolsEnabled: mcpToolsEnabled.value,
  });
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
    streaming: false,
  }));
  mergeActiveStreamIntoUi(sessionId);
  const active = getActiveChatStream(sessionId);
  sending.value = !!active;
  error.value = null;
  draft.value = "";
  scrollThreadToBottom();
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
  await router.push({ name: "chat-session", params: { sessionId: session.id } });
}

async function onCloseSession(sessionId: string) {
  const nextId = await deleteSession(sessionId);
  if (sessionId === activeSessionId.value) {
    await router.replace({ name: "chat-session", params: { sessionId: nextId } });
  }
}

async function send() {
  const text = draft.value.trim();
  if (!text || sending.value || !activeSessionId.value) return;

  error.value = null;
  sending.value = true;
  draft.value = "";

  const now = Date.now();
  messages.value.push({
    id: crypto.randomUUID(),
    role: "user",
    content: text,
    createdAt: now,
  });
  await persistMessages();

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

  streamAbort.value?.abort();
  const controller = new AbortController();
  streamAbort.value = controller;

  let ragDatasetNamesForTurn: string[] = [];
  const liveToolActivity: ChatToolActivityItem[] = [];

  try {
    await streamChat(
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
      },
    );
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

let statusPoll: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  void runtimeStore.refreshProbedStatus();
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
      @select="onSelectSession"
      @add="onAddSession"
      @close="onCloseSession"
    />

    <Message v-if="error" severity="error" :closable="false" class="w-full">
      {{ error }}
    </Message>

    <div
      ref="chatPanelRef"
      class="relative flex min-h-0 flex-1 flex-col gap-0"
    >
      <div
        v-if="attachedDatasets.length > 0 || mcpServers.length > 0"
        class="mb-3 flex w-full gap-3"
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