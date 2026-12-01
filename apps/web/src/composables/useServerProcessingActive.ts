import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useAppProcessingStore } from "@/stores/app-processing";
import { useRuntimeStore } from "@/stores/runtime";

const RUNTIME_TRANSITION = new Set([
  "stopping",
  "stopped",
  "starting",
  "loading_weights",
  "warming",
]);

/** True while the app-wide status floater would show server work in progress. */
export function useServerProcessingActive() {
  const appProcessing = useAppProcessingStore();
  const { hasTasks } = storeToRefs(appProcessing);

  const runtimeStore = useRuntimeStore();
  const {
    llmBusy,
    llmPhase,
    llmIntentionallyOffline,
    probedStatus,
  } = storeToRefs(runtimeStore);

  const floaterActive = computed(() => {
    if (hasTasks.value) return true;
    if (llmBusy.value) return true;
    return (
      llmIntentionallyOffline.value &&
      RUNTIME_TRANSITION.has(llmPhase.value)
    );
  });

  /** Block chat send and other LLM-dependent actions. */
  const serverProcessingActive = computed(() => {
    if (hasTasks.value) return true;
    if (llmBusy.value) return true;
    // Probe is source of truth once idle (avoids stuck warming after a missed WS ready).
    if (probedStatus.value?.llm.ok) return false;
    if (
      llmIntentionallyOffline.value &&
      RUNTIME_TRANSITION.has(llmPhase.value)
    ) {
      return true;
    }
    if (probedStatus.value) return !probedStatus.value.llm.ok;
    return llmPhase.value !== "ready";
  });

  /** Shown near chat Send when the composer is blocked. */
  const chatSendBlockReason = computed((): string | null => {
    if (probedStatus.value?.llm.ok && !hasTasks.value && !llmBusy.value) {
      return null;
    }
    if (hasTasks.value) return "Finishing another task…";
    if (llmBusy.value || RUNTIME_TRANSITION.has(llmPhase.value)) {
      return "Language model is restarting…";
    }
    if (probedStatus.value && !probedStatus.value.llm.ok) {
      return "Language model is offline. Open Configure → Runtime to start it.";
    }
    if (llmPhase.value !== "ready") {
      return "Checking language model…";
    }
    return null;
  });

  return { serverProcessingActive, floaterActive, chatSendBlockReason };
}