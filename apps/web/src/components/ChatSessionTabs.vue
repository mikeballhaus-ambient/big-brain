<script setup lang="ts">
import { computed } from "vue";
import { faPlus, faXmark } from "@fortawesome/free-solid-svg-icons";
import Button from "primevue/button";
import type { ChatSessionRecord } from "@/db/chat-db";
import { sessionTabMicroLabels } from "@/lib/ecan-session-indicators";

const props = defineProps<{
  sessions: ChatSessionRecord[];
  activeId: string | undefined;
  ncpBenchmarkMode?: boolean;
}>();

const tabLabels = computed(() => {
  const map = new Map<
    string,
    { savings: string | null; risk: string } | null
  >();
  for (const s of props.sessions) {
    map.set(s.id, sessionTabMicroLabels(s, props.ncpBenchmarkMode));
  }
  return map;
});

const emit = defineEmits<{
  select: [sessionId: string];
  add: [];
  close: [sessionId: string];
}>();

function onTabClick(sessionId: string) {
  if (sessionId !== props.activeId) emit("select", sessionId);
}
</script>

<template>
  <div
    class="flex shrink-0 items-center gap-1 overflow-x-auto rounded-border border border-surface bg-surface-0 px-2 py-1.5 dark:border-surface-600 dark:bg-surface-800"
    role="tablist"
    aria-label="Chat sessions"
  >
    <div
      v-for="session in sessions"
      :key="session.id"
      class="flex max-w-[12rem] shrink-0 items-stretch overflow-hidden rounded-border"
      :class="
        session.id === activeId
          ? 'bg-primary text-primary-contrast'
          : 'border border-transparent bg-surface-50 dark:bg-surface-900'
      "
    >
      <button
        type="button"
        role="tab"
        :aria-selected="session.id === activeId"
        class="min-w-0 flex-1 px-2.5 py-1 text-left text-sm transition-colors"
        :class="
          session.id === activeId
            ? ''
            : 'text-muted-color hover:bg-surface-100 hover:text-color dark:hover:bg-surface-700'
        "
        :title="session.title"
        @click="onTabClick(session.id)"
      >
        <span class="block truncate">{{ session.title }}</span>
        <span
          v-if="tabLabels.get(session.id)"
          class="mt-0.5 flex items-center justify-between gap-1 text-[10px] leading-tight opacity-90"
          :class="session.id === activeId ? 'text-primary-contrast/90' : 'text-muted-color'"
        >
          <span class="truncate">{{ tabLabels.get(session.id)?.savings ?? "— save" }}</span>
          <span class="shrink-0 truncate">{{ tabLabels.get(session.id)?.risk }}</span>
        </span>
      </button>
      <button
        type="button"
        class="shrink-0 px-1.5 py-1.5 text-sm opacity-70 transition-opacity hover:opacity-100"
        :class="
          session.id === activeId
            ? 'hover:bg-black/10'
            : 'text-muted-color hover:bg-surface-200 dark:hover:bg-surface-600'
        "
        :aria-label="`Close ${session.title}`"
        @click="emit('close', session.id)"
      >
        <FaIcon :icon="faXmark" class="h-3 w-3" aria-hidden="true" />
      </button>
    </div>

    <Button
      type="button"
      severity="secondary"
      text
      rounded
      aria-label="New chat session"
      class="shrink-0 !px-2"
      @click="emit('add')"
    >
      <template #icon>
        <FaIcon :icon="faPlus" />
      </template>
    </Button>
  </div>
</template>