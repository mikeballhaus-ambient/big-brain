<script setup lang="ts">
import { computed } from "vue";
import Card from "primevue/card";
import VoiceJobProgressBlock from "@/components/VoiceJobProgressBlock.vue";
import { storeToRefs } from "pinia";
import { useAppProcessingStore } from "@/stores/app-processing";
import { useRuntimeStore } from "@/stores/runtime";
import type { VoiceJobUiProgress } from "@/composables/useVoiceJobProgress";
import { useServerProcessingActive } from "@/composables/useServerProcessingActive";

const appProcessing = useAppProcessingStore();
const { taskList, hasTasks } = storeToRefs(appProcessing);

const runtimeStore = useRuntimeStore();
const { llmDisplayLabel } = storeToRefs(runtimeStore);

const { floaterActive } = useServerProcessingActive();

const showRuntimeLlm = computed(
  () => hasTasks.value === false && floaterActive.value,
);

const runtimeProgress = computed(
  (): VoiceJobUiProgress => ({
    message: llmDisplayLabel.value,
    barMode: "indeterminate",
  }),
);

const rows = computed(() => {
  const items = taskList.value.map((t) => ({
    id: t.id,
    source: t.source,
    progress: {
      message: t.message,
      barMode: t.barMode,
      barValue: t.barValue,
      step: t.step,
    } satisfies VoiceJobUiProgress,
  }));
  if (showRuntimeLlm.value) {
    items.push({
      id: "__runtime_llm__",
      source: "Language model",
      progress: runtimeProgress.value,
    });
  }
  return items;
});

const visible = computed(() => rows.value.length > 0);
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="pointer-events-none fixed bottom-4 right-4 z-[2000] w-full max-w-sm"
      aria-live="polite"
      aria-label="Server activity"
    >
      <Card
        class="pointer-events-auto shadow-lg dark:border dark:border-surface-600"
        :pt="{ body: { class: 'p-3' }, content: { class: 'p-0' } }"
      >
        <template #title>
          <span class="text-sm font-medium text-color">Working…</span>
        </template>
        <template #content>
          <ul class="m-0 list-none space-y-3 p-0">
            <li v-for="row in rows" :key="row.id">
              <p
                v-if="row.source"
                class="m-0 mb-1 text-xs font-medium text-muted-color"
              >
                {{ row.source }}
              </p>
              <VoiceJobProgressBlock :progress="row.progress" />
            </li>
          </ul>
        </template>
      </Card>
    </div>
  </Teleport>
</template>