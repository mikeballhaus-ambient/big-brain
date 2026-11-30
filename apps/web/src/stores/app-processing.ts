import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { VoiceJobUiProgress } from "@/composables/useVoiceJobProgress";

export type AppProcessingTask = VoiceJobUiProgress & {
  /** Short context, e.g. "Agent", "Personality" */
  source?: string;
};

export const useAppProcessingStore = defineStore("appProcessing", () => {
  const tasks = ref<Record<string, AppProcessingTask>>({});

  function setTask(id: string, task: AppProcessingTask) {
    tasks.value = { ...tasks.value, [id]: task };
  }

  function clearTask(id: string) {
    if (!(id in tasks.value)) return;
    const next = { ...tasks.value };
    delete next[id];
    tasks.value = next;
  }

  function clearAll() {
    tasks.value = {};
  }

  const taskList = computed(() =>
    Object.entries(tasks.value).map(([id, task]) => ({ id, ...task })),
  );

  const hasTasks = computed(() => taskList.value.length > 0);

  return { tasks, taskList, hasTasks, setTask, clearTask, clearAll };
});