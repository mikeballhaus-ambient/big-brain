<script setup lang="ts">
import type { ChatToolActivityItem } from "@big-brain/shared";
import ChatMetaDisclosure from "@/components/ChatMetaDisclosure.vue";
import { formatToolResultPreview } from "@/lib/format-tool-result-preview";

defineProps<{
  activity: ChatToolActivityItem[];
}>();

function preview(item: ChatToolActivityItem) {
  if (!item.resultPreview) return null;
  return formatToolResultPreview(item.resultPreview);
}
</script>

<template>
  <ChatMetaDisclosure
    :show-label="`Show tools used (${activity.length})`"
    :hide-label="`Hide tools used (${activity.length})`"
    max-panel-class="max-h-96"
    :pre-wrap="false"
  >
    <ul>
      <li
        v-for="item in activity"
        :key="item.toolCallId"
        class="space-y-1.5"
      >
        <div>
          <span
            class="font-medium"
            :class="item.ok ? 'text-color' : 'text-red-500 dark:text-red-400'"
          >
            {{ item.serverName ? `${item.serverName} / ` : ""
            }}{{ item.toolName }}
          </span>
          <span
            v-if="item.durationMs != null"
            class="text-muted-color"
          >
            · {{ item.durationMs }} ms
          </span>
        </div>
        <pre
          v-if="preview(item)?.kind === 'json'"
          class="m-0 max-h-72 overflow-auto rounded-border border border-surface bg-surface-50 p-2 font-mono text-[11px] leading-relaxed whitespace-pre text-color dark:border-surface-600 dark:bg-surface-950"
        >{{ preview(item)!.display }}</pre>
        <p
          v-else-if="preview(item)"
          class="m-0 max-h-72 overflow-auto whitespace-pre-wrap break-words text-muted-color"
        >
          {{ preview(item)!.display }}
        </p>
      </li>
    </ul>
  </ChatMetaDisclosure>
</template>