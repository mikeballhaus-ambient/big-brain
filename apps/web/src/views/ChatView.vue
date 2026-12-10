<script setup lang="ts">
defineOptions({ name: "ChatView" });

import { computed, nextTick, onActivated, onMounted, onUnmounted, ref, watch } from "vue";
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
import { splitAssistantEpisodicSnapshot } from "@big-brain/shared";
import ChatMessageBody from "@/components/ChatMessageBody.vue";
import Button from "primevue/button";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import ChatKnowledgeAccordion from "@/components/ChatKnowledgeAccordion.vue";
import ChatMcpToolsAccordion from "@/components/ChatMcpToolsAccordion.vue";
import ChatToolActivity from "@/components/ChatToolActivity.vue";
import ChatCognitionOffload from "@/components/ChatCognitionOffload.vue";
import ChatEpisodicToggle from "@/components/ChatEpisodicToggle.vue";
import ChatPromptDebugPanel from "@/components/ChatPromptDebugPanel.vue";
import ChatEcanIndicatorChips from "@/components/ChatEcanIndicatorChips.vue";
import { fetchMcpServers } from "@/api/mcp-servers";
import ChatSessionTabs from "@/components/ChatSessionTabs.vue";
import ChatEcanBenchPanel from "@/components/ChatEcanBenchPanel.vue";
import ChatSessionTodos from "@/components/ChatSessionTodos.vue";
import ChatStreamFailureBanner from "@/components/ChatStreamFailureBanner.vue";
import {
  classifyStreamFailure,
  shouldShowSupervisorSendBanner,
  type ChatStreamFailureDisplay,
} from "@/lib/chat-stream-failure";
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
  trackChatInflight,
  waitForChatInflight,
} from "@/composables/chat-inflight";
import {
  createSession,
  createDelegatedChatSession,
  deleteSession,
  getSession,
  refreshSessionList,
  resolveDefaultSessionId,
  resolveChatRouteSessionId,
  rememberActiveChatSessionId,
  enqueueSessionRagSettings,
  flushSessionRagSettings,
  flushSessionWrites,
  recordSessionPreTurnAuditFailure,
  saveSessionMessages,
  useChatSessionStore,
} from "@/composables/useChatSessionStore";
import {
  manifestsThroughMessage,
  turnSavingsOptionsForMessage,
} from "@/lib/ecan-session-indicators";
import {
  buildPersistableMessages,
  pruneHollowAssistantShells,
} from "@/lib/chat-message-persist";
import {
  enrichManifestWithEpisodicSplit,
  episodicFieldsFromSplit,
} from "@/lib/chat-episodic-display";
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
  promptDebug?: { turnId: string; virtualPath: string };
  episodicSnapshotText?: string;
  episodicInBand?: boolean;
  /** Reloaded stub when a stream never completed (e.g. page refresh during MCP). */
  replyInterrupted?: boolean;
  /** Empty assistant row after reload — scope/message Dexie races or incomplete pagehide flush. */
  replyStorageIncomplete?: boolean;
};

const router = useRouter();
const route = useRoute();
const { sessions } = useChatSessionStore();
const { serverProcessingActive, chatSendBlockReason } = useServerProcessingActive();
const runtimeStore = useRuntimeStore();

const activeSessionId = computed(
  () => route.params.sessionId as string | undefined,
);

/** Tab strip reads Dexie `sessions`; overlay live messages for the active tab so ECAN micro-labels update without waiting on persist. */
const sessionsForTabStrip = computed(() => {
  const id = activeSessionId.value;
  if (!id) return sessions.value;
  return sessions.value.map((s) => {
    if (s.id !== id) return s;
    const live: import("@/db/chat-db").StoredChatMessage[] = messages.value
      .filter((m) => !(m.streaming && !m.content))
      .map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.createdAt ?? Date.now(),
        planeManifest: m.planeManifest,
        toolActivity: m.toolActivity ?? m.liveToolActivity,
        pendingReply:
          m.role === "assistant" &&
          Boolean(m.streaming && !m.planeManifest),
      }));
    if (live.length === 0) return s;
    return { ...s, messages: live };
  });
});

const activeSessionForEcan = computed(() => {
  const id = activeSessionId.value;
  if (!id) return undefined;
  return sessionsForTabStrip.value.find((s) => s.id === id);
});

const draft = ref("");
const messages = ref<UiMessage[]>([]);
const streamFailure = ref<ChatStreamFailureDisplay | null>(null);
const sending = ref(false);

function applyStreamFailure(
  message: string,
  errorClass?: import("@big-brain/shared").ChatStreamErrorClass,
  riskCode?: import("@big-brain/shared").ChatStreamRiskCode,
) {
  const display = classifyStreamFailure(message, errorClass, riskCode);
  if (
    shouldShowSupervisorSendBanner(
      display,
      ecanEffective.value?.ecanReference === true,
    )
  ) {
    streamFailure.value = display;
  }
}

const showStreamFailureBanner = computed(() => streamFailure.value != null);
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

/** Prior-turn abort cleanup used to clear `streaming` — show ellipsis while send is in flight. */
const showOrphanTypingPlaceholder = computed(() => {
  if (!sending.value) return false;
  return !messages.value.some(
    (m) => m.role === "assistant" && m.streaming && !m.content.trim(),
  );
});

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
  companionDefaultIds: string[],
  stored: string[] | undefined,
  newTab: boolean,
): string[] {
  const allowed = new Set(availableIds);
  const pick = (ids: string[]) => ids.filter((id) => allowed.has(id));
  const unset =
    stored === undefined || (newTab && stored.length === 0);
  if (unset) return pick(companionDefaultIds);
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
    const companionDefaultMcpIds =
      summary.companion.defaultMcpServerIds ?? [];
    enabledMcpServerIds.value = resolveEnabledMcpServerIds(
      mcpAvailableIds,
      companionDefaultMcpIds,
      session?.enabledMcpServerIds,
      newTab,
    );
    mcpToolsEnabled.value =
      session?.mcpToolsEnabled ??
      enabledMcpServerIds.value.length > 0;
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
  const pruned = pruneHollowAssistantShells(session.messages);
  if (pruned.length !== session.messages.length && activeSessionId.value === sessionId) {
    void saveSessionMessages(sessionId, pruned);
  }
  messages.value = pruned.map((m) => {
    const interrupted =
      m.role === "assistant" &&
      m.pendingReply === true &&
      !m.content.trim() &&
      !m.planeManifest &&
      !(m.toolActivity?.length);
    const storageIncomplete =
      m.role === "assistant" &&
      !interrupted &&
      !m.content.trim() &&
      !m.planeManifest &&
      !(m.toolActivity?.length);
    return {
      id: m.id,
      role: m.role,
      content: m.content,
      createdAt: m.createdAt,
      planeManifest: m.planeManifest,
      episodicSnapshotText:
        m.episodicSnapshotText ??
        m.planeManifest?.owmCommit?.episodicSnapshotText,
      episodicInBand:
        m.episodicInBand ?? m.planeManifest?.owmCommit?.episodicInBand,
      toolActivity: m.toolActivity,
      streaming: false,
      replyInterrupted: interrupted,
      replyStorageIncomplete: storageIncomplete,
    };
  });
  mergeActiveStreamIntoUi(sessionId);
  const active = getActiveChatStream(sessionId);
  sending.value = !!active;
  streamFailure.value = null;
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
  const stored = buildPersistableMessages(messages.value);
  try {
    await saveSessionMessages(sessionId, stored);
  } catch (err) {
    console.error("[chat] IndexedDB persist failed", err);
  }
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
    const id = await resolveChatRouteSessionId();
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
    const mcpAvailableIds = new Set(
      allMcp.filter((s) => s.enabled).map((s) => s.id),
    );
    const defaultMcpIds = (summary.companion.defaultMcpServerIds ?? []).filter(
      (id) => mcpAvailableIds.has(id),
    );
    await enqueueSessionRagSettings(session.id, {
      enabledDatasetIds: summary.datasets.map((d) => d.id),
      ragEnabled: true,
      enabledMcpServerIds: defaultMcpIds,
      mcpToolsEnabled: defaultMcpIds.length > 0,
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
  const fromComposer = typeof messageText !== "string";
  const text = (fromComposer ? draft.value : messageText).trim();
  if (!text || sending.value || !activeSessionId.value) return;

  streamFailure.value = null;
  sending.value = true;
  if (fromComposer) draft.value = "";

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
    void persistMessages();
  }

  const assistantId = crypto.randomUUID();
  const sessionId = activeSessionId.value;

  const runSend = async () => {
  const streamGeneration = sessionId
    ? startActiveChatStream(sessionId, assistantId)
    : 0;
  messages.value.push({
    id: assistantId,
    role: "assistant",
    content: "",
    createdAt: now,
    streaming: true,
  });
  schedulePersistMessages();
  scrollThreadToBottom();

  const apiMessages: ChatMessage[] = messages.value
    .filter((m) => m.id !== assistantId)
    .map(({ role, content }) => ({ role, content }));

  if (sessionId) {
    persistChatScopesForSession(sessionId);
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
  let gotStreamTerminal = false;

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
            schedulePersistMessages();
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
          schedulePersistMessages();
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
            schedulePersistMessages();
          }
        } else if (event.type === "done") {
          gotStreamTerminal = true;
          const row = messages.value.find((m) => m.id === assistantId);
          if (row) {
            const episodicSplit = splitAssistantEpisodicSnapshot(
              event.assistantMessage.content,
            );
            row.content = episodicSplit.publicText;
            Object.assign(row, episodicFieldsFromSplit(episodicSplit));
            row.planeManifest = enrichManifestWithEpisodicSplit(
              event.planeManifest,
              episodicSplit,
            );
            if (
              event.promptDebug &&
              typeof event.promptDebug.turnId === "string"
            ) {
              row.promptDebug = event.promptDebug;
            }
            row.streaming = false;
            row.replyInterrupted = false;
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
            void flushPersistMessages();
          }
        } else if (event.type === "error") {
          gotStreamTerminal = true;
          applyStreamFailure(
            event.message,
            event.errorClass,
            event.riskCode,
          );
          messages.value = messages.value.filter((m) => m.id !== assistantId);
          if (sessionId) finishActiveChatStream(sessionId, streamGeneration);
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
    if (
      streamResult.errorClass === "assurance_blocked" &&
      sessionId
    ) {
      await recordSessionPreTurnAuditFailure(sessionId);
    }
    if (!gotStreamTerminal) {
      const row = messages.value.find((m) => m.id === assistantId);
      const hasPayload =
        row &&
        (row.content.trim().length > 0 ||
          row.planeManifest ||
          row.toolActivity?.length);
      if (!hasPayload) {
        applyStreamFailure(
          streamResult.errorMessage ??
            "Chat stream ended without a reply (try again).",
          streamResult.errorClass ?? "operational_error",
          streamResult.riskCode,
        );
        messages.value = messages.value.filter((m) => m.id !== assistantId);
        if (sessionId) finishActiveChatStream(sessionId, streamGeneration);
      }
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") {
      const row = messages.value.find((m) => m.id === assistantId);
      if (
        row &&
        !row.content.trim() &&
        !row.planeManifest &&
        !row.toolActivity?.length
      ) {
        row.replyInterrupted = true;
      }
    } else {
      applyStreamFailure(
        e instanceof Error ? e.message : "Send failed",
        "operational_error",
      );
      messages.value = messages.value.filter((m) => m.id !== assistantId);
      if (sessionId) finishActiveChatStream(sessionId, streamGeneration);
    }
  } finally {
    if (sessionId) finishActiveChatStream(sessionId, streamGeneration);
    const row = messages.value.find((m) => m.id === assistantId);
    if (row) row.streaming = false;
    if (!sessionId || !getActiveChatStream(sessionId)) {
      sending.value = false;
    }
    streamAbort.value = null;
    todoRefreshToken.value += 1;
    await flushPersistMessages();
    scrollThreadToBottom();
  }
  };

  const inflight = runSend();
  if (sessionId) trackChatInflight(sessionId, inflight);
  await inflight;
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

function manifestsThroughFor(msg: UiMessage) {
  return manifestsThroughMessage(storedMessagesForIndicators(), msg.id);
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
      applyStreamFailure(
        e instanceof Error ? e.message : "Delegation tab failed",
        "operational_error",
      );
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
  const onPageHide = () => {
    void (async () => {
      await flushPersistMessages();
      await flushSessionWrites();
    })();
  };
  window.addEventListener("pagehide", onPageHide);
  onUnmounted(() => window.removeEventListener("pagehide", onPageHide));
});

onUnmounted(() => {
  if (statusPoll) clearInterval(statusPoll);
  const sessionId = activeSessionId.value;
  if (sessionId) {
    persistChatScopesForSession(sessionId);
  }
  void (async () => {
    if (sessionId) await waitForChatInflight(sessionId);
    await flushPersistMessages();
    await flushSessionWrites();
  })();
});

onActivated(() => {
  void refreshSessionList();
  todoRefreshToken.value += 1;
  if (!activeSessionId.value) {
    void bootstrapRoute();
  }
});

watch(
  () => {
    const sessionId = activeSessionId.value;
    if (!sessionId) return null;
    const stream = activeChatStreams[sessionId];
    return stream
      ? { id: stream.assistantId, len: stream.content.length, gen: stream.generation }
      : null;
  },
  (stream) => {
    const sessionId = activeSessionId.value;
    if (!sessionId) return;
    if (stream) {
      mergeActiveStreamIntoUi(sessionId);
      sending.value = true;
      scrollThreadToBottom();
    } else {
      const active = getActiveChatStream(sessionId);
      sending.value = !!active;
    }
  },
);

watch(activeSessionId, async (sessionId, previous) => {
  if (!sessionId) {
    if (route.name === "chat" || route.name === "chat-session") {
      await bootstrapRoute();
    }
    return;
  }
  rememberActiveChatSessionId(sessionId);
  if (sessionId === previous) return;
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
      :sessions="sessionsForTabStrip"
      :active-id="activeSessionId"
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
    <ChatStreamFailureBanner
      v-if="showStreamFailureBanner && streamFailure"
      :failure="streamFailure"
    />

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
          <p
            v-if="msg.replyInterrupted"
            class="m-0 text-muted-color italic"
          >
            This reply did not finish (refresh or connection loss during tools). Send again to continue.
          </p>
          <p
            v-else-if="msg.replyStorageIncomplete"
            class="m-0 text-muted-color italic"
          >
            This reply wasn’t saved after refresh. Send again to continue the thread.
          </p>
          <span
            v-else-if="msg.streaming && !msg.content"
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
          <ChatPromptDebugPanel
            v-if="
              msg.role === 'assistant' &&
              !msg.streaming &&
              ecanEffective?.chatPromptDebug &&
              msg.promptDebug &&
              activeSessionId
            "
            :session-id="activeSessionId"
            :turn-id="msg.promptDebug.turnId"
          />
          <ChatCognitionOffload
            v-else-if="msg.role === 'assistant' && msg.planeManifest && !msg.streaming"
            :manifest="msg.planeManifest"
          />
          <ChatEpisodicToggle
            v-if="msg.role === 'assistant' && !msg.streaming"
            :content="msg.content"
            :plane-manifest="msg.planeManifest"
            :episodic-snapshot-text="msg.episodicSnapshotText"
            :episodic-in-band="msg.episodicInBand"
          />
          <ChatEcanIndicatorChips
            v-if="msg.role === 'assistant' && msg.planeManifest && !msg.streaming"
            :manifest="msg.planeManifest"
            :manifests-through-this-turn="manifestsThroughFor(msg)"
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
      <div
        v-if="showOrphanTypingPlaceholder"
        class="flex justify-start"
        aria-live="polite"
      >
        <div
          class="max-w-[85%] rounded-border border border-surface bg-surface-50 px-3 py-2 text-sm dark:border-surface-600 dark:bg-surface-800"
        >
          <span
            class="bb-typing-ellipsis text-muted-color"
            role="status"
            aria-label="Agent is typing"
          >
            <span class="bb-typing-dot" aria-hidden="true">.</span>
            <span class="bb-typing-dot" aria-hidden="true">.</span>
            <span class="bb-typing-dot" aria-hidden="true">.</span>
          </span>
          <p
            v-if="serverProcessingActive && chatSendBlockReason"
            class="m-0 mt-2 text-xs text-muted-color"
          >
            {{ chatSendBlockReason }}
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
        @click="() => void send()"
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