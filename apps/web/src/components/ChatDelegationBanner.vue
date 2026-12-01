<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import type { ChatSessionRecord } from "@/db/chat-db";

const props = defineProps<{
  session: ChatSessionRecord | undefined;
}>();

const router = useRouter();

const meta = computed(() => props.session?.delegationMeta);

function goParent() {
  const parent = meta.value?.parentSessionId;
  if (!parent) return;
  void router.push({ name: "chat-session", params: { sessionId: parent } });
}
</script>

<template>
  <div
    v-if="meta"
    class="mb-2 w-full rounded-border border border-primary/30 bg-primary/5 px-3 py-2 text-sm dark:border-primary/40 dark:bg-primary/10"
  >
    <p class="m-0 font-medium text-color">
      Delegated sub-task
      <span class="font-normal text-muted-color">
        · parent tab
        <button
          type="button"
          class="text-primary underline-offset-2 hover:underline"
          @click="goParent"
        >
          open
        </button>
      </span>
    </p>
    <p
      v-if="meta.scopesLocked"
      class="m-0 mt-1 text-xs text-muted-color"
    >
      Knowledge and tools are fixed for this delegation.
    </p>
  </div>
</template>