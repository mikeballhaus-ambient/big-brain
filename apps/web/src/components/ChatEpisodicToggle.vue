<script setup lang="ts">
import { ref } from "vue";
import type { OwmCommitSummary } from "@big-brain/shared";
import Button from "primevue/button";

const props = defineProps<{
  owmCommit?: OwmCommitSummary;
}>();

const open = ref(false);

const text = () => props.owmCommit?.episodicSnapshotText?.trim() ?? "";
</script>

<template>
  <div
    v-if="text()"
    class="m-0 mt-2 border-t border-surface pt-2 dark:border-surface-600"
  >
    <Button
      type="button"
      :label="
        open
          ? 'Hide episodic (OWM)'
          : 'Show episodic (OWM)'
      "
      link
      size="small"
      class="!h-auto !p-0 text-xs"
      :aria-expanded="open"
      @click="open = !open"
    />
    <span
      v-if="owmCommit?.episodicInBand === true"
      class="ml-2 text-xs text-muted-color"
    >
      in-band
    </span>
    <span
      v-else-if="owmCommit?.episodicInBand === false"
      class="ml-2 text-xs text-muted-color"
    >
      full reply fallback
    </span>
    <pre
      v-if="open"
      class="m-0 mt-2 max-h-64 overflow-auto rounded-border border border-surface bg-surface-0 p-2 text-xs whitespace-pre-wrap text-color dark:border-surface-600 dark:bg-surface-900"
    >{{ text() }}</pre>
  </div>
</template>