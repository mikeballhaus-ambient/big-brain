import { onBeforeUnmount, ref } from "vue";

export type ProgressStep = { afterMs: number; label: string };

/**
 * Updates a label on a timer while a long-running request is in flight (no server streaming).
 */
export function useIndeterminateProgress(steps: ProgressStep[]) {
  const label = ref("");
  let timer: ReturnType<typeof setInterval> | null = null;
  let startedAt = 0;

  function start(initial = steps[0]?.label ?? "Working…") {
    stop();
    startedAt = Date.now();
    label.value = initial;
    timer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const active = [...steps].reverse().find((s) => elapsed >= s.afterMs);
      if (active) label.value = active.label;
    }, 400);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    label.value = "";
  }

  onBeforeUnmount(() => stop());

  return { label, start, stop };
}