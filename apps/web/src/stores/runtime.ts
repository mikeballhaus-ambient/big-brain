import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { WsEvent } from "@big-brain/shared";
import {
  connectRuntimeWs,
  fetchRuntimeStatus,
  restartLlm,
  startLlm,
  stopLlm,
  type RuntimeStatus,
} from "@/api/runtime";

export type LlmLifecyclePhase =
  | "unknown"
  | "ready"
  | "unreachable"
  | "stopping"
  | "stopped"
  | "starting"
  | "loading_weights"
  | "warming"
  | "error";

export type LlmOperationReason = "manual" | "voice_switch";

const TRANSITION_PHASES: LlmLifecyclePhase[] = [
  "stopping",
  "stopped",
  "starting",
  "loading_weights",
  "warming",
];

async function waitForLlmReachable(
  wantOk: boolean,
  timeoutMs = 60_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const s = await fetchRuntimeStatus();
      if (s.llm.ok === wantOk) return true;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

export const useRuntimeStore = defineStore("runtime", () => {
  const llmPhase = ref<LlmLifecyclePhase>("unknown");
  const operationReason = ref<LlmOperationReason | null>(null);
  const llmBusy = ref(false);
  const lastLlmError = ref<string | null>(null);
  const probedStatus = ref<RuntimeStatus | null>(null);
  const activity = ref<WsEvent[]>([]);

  let disconnectWs: (() => void) | null = null;
  let wsSubscribers = 0;

  const llmIntentionallyOffline = computed(() => {
    if (TRANSITION_PHASES.includes(llmPhase.value)) return true;
    if (operationReason.value && llmPhase.value !== "ready") return true;
    return llmBusy.value;
  });

  const llmDisplayLabel = computed(() => {
    if (operationReason.value === "voice_switch" && llmPhase.value !== "ready") {
      if (llmPhase.value === "loading_weights") return "Restarting — loading weights…";
      if (llmPhase.value === "starting") return "Restarting — starting…";
      if (llmPhase.value === "stopping") return "Restarting — stopping…";
      if (llmPhase.value === "stopped") return "Restarting — waiting to start…";
      return "Restarting for personality change…";
    }
    switch (llmPhase.value) {
      case "ready":
        return "Reachable";
      case "stopping":
        return "Stopping…";
      case "stopped":
        return "Stopped";
      case "starting":
        return "Starting…";
      case "loading_weights":
        return "Loading weights…";
      case "warming":
        return "Warming up inference…";
      case "error":
        return lastLlmError.value ?? "Error";
      case "unreachable":
        return probedStatus.value?.llm.message ?? "Unreachable";
      default:
        if (probedStatus.value?.llm.ok) return "Reachable";
        return probedStatus.value?.llm.message ?? "Checking…";
    }
  });

  const llmDisplaySeverity = computed((): "success" | "info" | "warn" | "danger" => {
    if (llmPhase.value === "ready" || probedStatus.value?.llm.ok) return "success";
    if (llmIntentionallyOffline.value) return "info";
    if (llmPhase.value === "error") return "danger";
    return "danger";
  });

  function pushActivity(event: WsEvent) {
    activity.value = [event, ...activity.value].slice(0, 40);
    if (event.channel !== "runtime") return;

    const message =
      event.payload?.message != null ? String(event.payload.message) : null;

    switch (event.type) {
      case "runtime.llm.stopping":
        llmPhase.value = "stopping";
        break;
      case "runtime.llm.stopped":
        llmPhase.value = "stopped";
        break;
      case "runtime.llm.starting":
        llmPhase.value = "starting";
        break;
      case "runtime.llm.loading_weights":
        llmPhase.value = "loading_weights";
        break;
      case "runtime.llm.warming":
        llmPhase.value = "warming";
        break;
      case "runtime.llm.ready":
        llmPhase.value = "ready";
        operationReason.value = null;
        llmBusy.value = false;
        lastLlmError.value = null;
        void refreshProbedStatus();
        break;
      case "runtime.llm.error":
        llmPhase.value = "error";
        lastLlmError.value = message ?? "start/stop failed";
        llmBusy.value = false;
        void refreshProbedStatus();
        break;
      default:
        break;
    }
  }

  function ensureWsConnected() {
    wsSubscribers += 1;
    if (disconnectWs) return;
    disconnectWs = connectRuntimeWs((event) => pushActivity(event));
  }

  function releaseWs() {
    wsSubscribers = Math.max(0, wsSubscribers - 1);
    if (wsSubscribers === 0 && disconnectWs) {
      disconnectWs();
      disconnectWs = null;
    }
  }

  function applyProbedStatus(status: RuntimeStatus) {
    probedStatus.value = status;
    if (status.llm.ok) {
      llmPhase.value = "ready";
      operationReason.value = null;
      lastLlmError.value = null;
      llmBusy.value = false;
    } else if (!status.llm.ok && llmPhase.value === "unknown") {
      llmPhase.value = "unreachable";
    }
  }

  async function refreshProbedStatus() {
    try {
      applyProbedStatus(await fetchRuntimeStatus());
    } catch {
      probedStatus.value = null;
    }
  }

  async function requestStop(reason: LlmOperationReason) {
    llmBusy.value = true;
    operationReason.value = reason;
    lastLlmError.value = null;
    try {
      await stopLlm();
    } catch (e) {
      llmBusy.value = false;
      operationReason.value = null;
      throw e;
    }
  }

  async function requestStart(reason: LlmOperationReason) {
    llmBusy.value = true;
    operationReason.value = reason;
    lastLlmError.value = null;
    try {
      await startLlm();
    } catch (e) {
      llmBusy.value = false;
      operationReason.value = null;
      throw e;
    }
  }

  /** Stop then start so merged voice weights reload (single API operation — no stop/start race). */
  async function restartForVoiceSwitch(): Promise<
    "restarted" | "started" | "unavailable"
  > {
    ensureWsConnected();
    llmBusy.value = true;
    operationReason.value = "voice_switch";
    lastLlmError.value = null;
    try {
      const status = await fetchRuntimeStatus();
      probedStatus.value = status;
      const wasRunning = status.llm.ok;
      await restartLlm();
      return wasRunning ? "restarted" : "started";
    } catch {
      llmBusy.value = false;
      operationReason.value = null;
      return "unavailable";
    }
  }

  async function bootstrap() {
    ensureWsConnected();
    await refreshProbedStatus();
  }

  /** Drop voice-switch / start busy flags so chat and save are not stuck after failure. */
  function clearLlmOperation() {
    llmBusy.value = false;
    operationReason.value = null;
    void refreshProbedStatus().then(() => {
      if (!probedStatus.value?.llm.ok && llmPhase.value !== "error") {
        llmPhase.value = "unreachable";
      }
    });
  }

  /** Block until `runtime.llm.ready` (or error / timeout) after start/restart. */
  function waitForLlmReady(timeoutMs = 600_000): Promise<boolean> {
    ensureWsConnected();
    if (llmPhase.value === "ready" && probedStatus.value?.llm.ok) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const deadline = Date.now() + timeoutMs;
      let polls = 0;
      const finish = (ok: boolean) => {
        if (!ok) clearLlmOperation();
        resolve(ok);
      };
      const tick = () => {
        if (llmPhase.value === "ready") {
          void refreshProbedStatus().then(() =>
            finish(probedStatus.value?.llm.ok === true),
          );
          return;
        }
        if (llmPhase.value === "error") {
          finish(false);
          return;
        }
        if (Date.now() > deadline) {
          llmPhase.value = probedStatus.value?.llm.ok ? "ready" : "unreachable";
          finish(false);
          return;
        }
        polls += 1;
        if (polls % 4 === 0) void refreshProbedStatus();
        setTimeout(tick, 500);
      };
      tick();
    });
  }

  return {
    llmPhase,
    operationReason,
    llmBusy,
    lastLlmError,
    probedStatus,
    activity,
    llmIntentionallyOffline,
    llmDisplayLabel,
    llmDisplaySeverity,
    ensureWsConnected,
    releaseWs,
    applyProbedStatus,
    refreshProbedStatus,
    requestStop,
    requestStart,
    restartForVoiceSwitch,
    waitForLlmReady,
    clearLlmOperation,
    bootstrap,
  };
});