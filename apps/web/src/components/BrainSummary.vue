<script setup lang="ts">
import type { CompanionSummary } from "@big-brain/shared";
import Button from "primevue/button";
import { useRouter } from "vue-router";

defineProps<{
  summary: CompanionSummary | null;
}>();

const router = useRouter();
</script>

<template>
  <div v-if="summary" class="space-y-2">
    <p v-if="summary.datasets.length === 0" class="m-0 text-sm text-muted-color">
      No knowledge sets attached —
      <Button
        label="Grow brain"
        link
        class="!p-0 align-baseline"
        @click="router.push('/grow/acquire')"
      />
      to add some.
    </p>
    <template v-else>
      <p class="m-0 text-sm text-muted-color">
        <strong class="font-medium text-color">{{ summary.datasets.length }}</strong>
        knowledge set{{ summary.datasets.length === 1 ? "" : "s" }},
        <strong class="font-medium text-color">{{ summary.totalChunks }}</strong>
        indexed chunk{{ summary.totalChunks === 1 ? "" : "s" }}.
      </p>
    </template>
  </div>
</template>