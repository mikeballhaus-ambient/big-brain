import type { Ref } from "vue";

export type VoiceJobUiProgress = {
  message: string;
  barMode: "indeterminate" | "determinate";
  /** 0–100 when barMode is determinate */
  barValue?: number;
  step?: { current: number; total: number };
};

export type VoiceJobSseEvent = {
  phase?: string;
  message?: string;
  step?: { current: number; total: number };
  percent?: number;
};

export function applyVoiceJobProgressEvent(
  ui: Ref<VoiceJobUiProgress | null>,
  ev: VoiceJobSseEvent,
  fallbackMessage?: string,
): void {
  const message = ev.message ?? fallbackMessage;
  if (!message && !ev.step) return;

  if (ev.step && ev.step.total > 0) {
    const value = Math.min(
      100,
      Math.max(0, Math.round((ev.step.current / ev.step.total) * 100)),
    );
    ui.value = {
      message: message ?? `Training step ${ev.step.current} of ${ev.step.total}`,
      barMode: "determinate",
      barValue: value,
      step: ev.step,
    };
    return;
  }

  if (message) {
    if (ui.value?.barMode === "determinate") {
      ui.value = { ...ui.value, message };
    } else {
      ui.value = { message, barMode: "indeterminate" };
    }
  }
}