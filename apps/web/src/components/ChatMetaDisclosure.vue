<script setup lang="ts">
import { ref } from "vue";
import Button from "primevue/button";

defineProps<{
  showLabel: string;
  hideLabel: string;
  /** Muted hint after the link (e.g. `in-band`, tool count). */
  suffix?: string;
  /** Tailwind max-height on scroll panel (default `max-h-64`). */
  maxPanelClass?: string;
  /** When false, panel does not force pre-wrap on all children. */
  preWrap?: boolean;
}>();

const open = ref(false);
</script>

<template>
  <div class="m-0 mt-2 border-t border-surface pt-2 dark:border-surface-600">
    <Button
      type="button"
      :label="open ? hideLabel : showLabel"
      link
      size="small"
      class="!h-auto !p-0 text-xs !text-primary"
      :aria-expanded="open"
      @click="open = !open"
    />
    <span
      v-if="suffix"
      class="ml-2 text-xs text-muted-color"
    >
      {{ suffix }}
    </span>
    <div
      v-if="open"
      class="bb-chat-meta-panel m-0 mt-2 overflow-auto rounded-border border border-surface bg-surface-0 p-2 text-xs text-color dark:border-surface-600 dark:bg-surface-900"
      :class="[maxPanelClass ?? 'max-h-64', preWrap !== false ? 'whitespace-pre-wrap' : '']"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped>
.bb-chat-meta-panel :deep(ul) {
  margin: 0;
  padding: 0;
  list-style: none;
}

.bb-chat-meta-panel :deep(li + li) {
  margin-top: 0.75rem;
}
</style>