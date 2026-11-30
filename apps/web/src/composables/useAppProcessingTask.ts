import { type ComputedRef, type Ref, onUnmounted, watch } from "vue";
import type { VoiceJobUiProgress } from "@/composables/useVoiceJobProgress";
import { useAppProcessingStore } from "@/stores/app-processing";

/** Mirror a local busy + progress state into the app-wide status floater. */
export function useAppProcessingTask(
  taskId: string,
  active: Ref<boolean> | ComputedRef<boolean>,
  progress: Ref<VoiceJobUiProgress | null> | ComputedRef<VoiceJobUiProgress | null>,
  options?: { source?: string; fallbackMessage?: string },
) {
  const store = useAppProcessingStore();
  const fallback = options?.fallbackMessage ?? "Working…";

  watch(
    [active, progress],
    () => {
      if (!active.value) {
        store.clearTask(taskId);
        return;
      }
      const p = progress.value;
      store.setTask(taskId, {
        message: p?.message ?? fallback,
        barMode: p?.barMode ?? "indeterminate",
        barValue: p?.barValue,
        step: p?.step,
        source: options?.source,
      });
    },
    { immediate: true },
  );

  onUnmounted(() => {
    store.clearTask(taskId);
  });
}