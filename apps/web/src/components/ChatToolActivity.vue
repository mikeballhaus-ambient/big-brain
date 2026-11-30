<script setup lang="ts">
import { ref } from "vue";
import type { ChatToolActivityItem } from "@big-brain/shared";
import Panel from "primevue/panel";

defineProps<{
  activity: ChatToolActivityItem[];
}>();

const collapsed = ref(true);
</script>

<template>
  <Panel
    v-model:collapsed="collapsed"
    toggleable
    class="mt-2 border-none bg-transparent p-0 shadow-none"
    :pt="{
      header: { class: 'p-0 border-0 bg-transparent' },
      content: { class: 'p-0 pt-1' },
      title: { class: 'text-xs font-normal text-muted-color' },
    }"
  >
    <template #header>
      <span class="text-xs text-muted-color">
        Tools used ({{ activity.length }})
      </span>
    </template>
    <ul class="m-0 list-none space-y-1 p-0 text-xs text-muted-color">
      <li v-for="item in activity" :key="item.toolCallId">
        <span
          class="font-medium"
          :class="item.ok ? 'text-color' : 'text-red-500 dark:text-red-400'"
        >
          {{ item.serverName ? `${item.serverName} / ` : ""
          }}{{ item.toolName }}
        </span>
        <span v-if="item.durationMs != null"> · {{ item.durationMs }} ms</span>
        <p v-if="item.resultPreview" class="m-0 mt-0.5 whitespace-pre-wrap">
          {{ item.resultPreview }}
        </p>
      </li>
    </ul>
  </Panel>
</template>