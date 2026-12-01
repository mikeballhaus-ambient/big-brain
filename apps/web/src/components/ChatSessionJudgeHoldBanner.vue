<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import Message from "primevue/message";
import type { SessionJudgeHold } from "@big-brain/shared";
import {
  continueSessionJudgeHold,
  fetchSessionJudgeHolds,
} from "@/api/ecan";

const props = defineProps<{
  sessionId: string;
}>();

const emit = defineEmits<{ resolved: [] }>();

const holds = ref<SessionJudgeHold[]>([]);
const loading = ref(false);
const acting = ref(false);
const error = ref<string | null>(null);

async function refresh() {
  loading.value = true;
  error.value = null;
  try {
    const data = await fetchSessionJudgeHolds(props.sessionId);
    holds.value = data.holds;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load judge holds";
    holds.value = [];
  } finally {
    loading.value = false;
  }
}

async function acknowledge(hold: SessionJudgeHold) {
  acting.value = true;
  error.value = null;
  try {
    await continueSessionJudgeHold(props.sessionId, hold.id);
    await refresh();
    emit("resolved");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Continue failed";
  } finally {
    acting.value = false;
  }
}

onMounted(refresh);
watch(() => props.sessionId, refresh);
</script>

<template>
  <div v-if="holds.length" class="mb-2 w-full">
    <Message severity="warn" :closable="false" class="mb-2 w-full">
      <p class="m-0 font-medium">Session paused — supervisor review</p>
      <p class="m-0 mt-1 text-sm">
        Post-turn judge flagged turn {{ holds[0]?.turnIndex }}.
        Further messages are blocked until you acknowledge (reference pattern for
        long-running agent supervisors).
      </p>
    </Message>
    <Message v-if="error" severity="error" class="mb-2">{{ error }}</Message>
    <div
      v-for="hold in holds"
      :key="hold.id"
      class="mb-2 w-full rounded-border border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm dark:border-amber-400/30"
    >
      <p class="m-0 text-xs uppercase text-muted-color">
        Verdict {{ hold.verdict }} · risk {{ hold.auditRiskBand }}
      </p>
      <p class="m-0 mt-1 text-xs text-amber-800 dark:text-amber-300">
        {{ hold.rationale }}
      </p>
      <p class="m-0 mt-2 line-clamp-4 font-mono text-xs text-muted-color">
        {{ hold.assistantExcerpt }}
      </p>
      <Button
        class="mt-2"
        label="Acknowledge & continue"
        size="small"
        :loading="acting"
        @click="acknowledge(hold)"
      />
    </div>
    <p v-if="loading" class="text-xs text-muted-color">Loading…</p>
  </div>
</template>