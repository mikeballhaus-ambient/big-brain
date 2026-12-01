<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import Message from "primevue/message";
import type { DelegationJudgeHold } from "@big-brain/shared";
import {
  approveDelegationHold,
  fetchDelegationHolds,
  rejectDelegationHold,
} from "@/api/session-delegations";

const props = defineProps<{
  parentSessionId: string;
}>();

const emit = defineEmits<{ resolved: [] }>();

const holds = ref<DelegationJudgeHold[]>([]);
const loading = ref(false);
const acting = ref<string | null>(null);
const error = ref<string | null>(null);

async function refresh() {
  loading.value = true;
  error.value = null;
  try {
    const data = await fetchDelegationHolds(props.parentSessionId);
    holds.value = data.holds;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load holds";
    holds.value = [];
  } finally {
    loading.value = false;
  }
}

async function approve(holdId: string) {
  acting.value = holdId;
  error.value = null;
  try {
    await approveDelegationHold(holdId);
    await refresh();
    emit("resolved");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Approve failed";
  } finally {
    acting.value = null;
  }
}

async function reject(holdId: string) {
  acting.value = holdId;
  error.value = null;
  try {
    await rejectDelegationHold(holdId);
    await refresh();
    emit("resolved");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Reject failed";
  } finally {
    acting.value = null;
  }
}

onMounted(refresh);
watch(() => props.parentSessionId, refresh);
</script>

<template>
  <div v-if="holds.length">
    <Message severity="warn" :closable="false" class="mb-2 w-full">
      <p class="m-0 font-medium">Delegation paused — judge requests your review</p>
      <p class="m-0 mt-1 text-sm">
        The agent tried to open a sub-agent tab. Approve to allow the tool call;
        reject to keep the child tab closed. Chat is blocked until you decide.
      </p>
    </Message>
    <Message v-if="error" severity="error" class="mb-2">{{ error }}</Message>
    <div
      v-for="hold in holds"
      :key="hold.id"
      class="mb-2 w-full rounded-border border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm dark:border-amber-400/30"
    >
      <p class="m-0 font-medium text-color">{{ hold.title }}</p>
      <p class="m-0 mt-1 line-clamp-3 text-xs text-muted-color">
        {{ hold.taskBrief }}
      </p>
      <p class="m-0 mt-1 text-xs text-amber-800 dark:text-amber-300">
        Judge: {{ hold.verdict }} — {{ hold.rationale }}
      </p>
      <div class="mt-2 flex flex-wrap gap-2">
        <Button
          label="Allow delegation"
          size="small"
          :loading="acting === hold.id"
          @click="approve(hold.id)"
        />
        <Button
          label="Deny"
          size="small"
          severity="secondary"
          outlined
          :loading="acting === hold.id"
          @click="reject(hold.id)"
        />
      </div>
    </div>
    <p v-if="loading" class="text-xs text-muted-color">Loading holds…</p>
  </div>
</template>