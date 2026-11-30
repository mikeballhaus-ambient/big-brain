<script setup lang="ts">
import { computed } from "vue";
import ProgressBar from "primevue/progressbar";
import type { VoiceJobUiProgress } from "@/composables/useVoiceJobProgress";

const props = defineProps<{
  progress: VoiceJobUiProgress;
}>();

const barValue = computed(() => {
  const p = props.progress;
  if (p.barMode !== "determinate") return undefined;
  if (p.step && p.step.total > 0) {
    return Math.min(100, Math.round((p.step.current / p.step.total) * 100));
  }
  return p.barValue ?? 0;
});

const caption = computed(() => {
  const p = props.progress;
  if (p.barMode === "determinate" && p.step && p.step.total > 0) {
    const pct = barValue.value ?? 0;
    return `Step ${p.step.current} of ${p.step.total} · ${pct}%`;
  }
  return p.message;
});
</script>

<template>
  <div class="bb-voice-job-progress space-y-2" role="status" aria-live="polite">
    <ProgressBar
      :mode="progress.barMode"
      :value="barValue"
      :show-value="false"
    />
    <p class="m-0 text-sm text-color">{{ caption }}</p>
  </div>
</template>

<style scoped>
.bb-voice-job-progress :deep(.p-progressbar) {
  height: 0.625rem;
  border-radius: var(--p-border-radius-md, 0.375rem);
}

.bb-voice-job-progress :deep(.p-progressbar-value) {
  border-radius: var(--p-border-radius-md, 0.375rem);
}
</style>