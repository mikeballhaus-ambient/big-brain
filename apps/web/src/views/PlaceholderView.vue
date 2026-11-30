<script setup lang="ts">
import { useRoute } from "vue-router";
import Card from "primevue/card";
import Tag from "primevue/tag";

const route = useRoute();
</script>

<template>
  <Card
    class="bb-placeholder-card max-w-xl border border-dashed border-surface shadow-none dark:border-surface-500"
  >
    <template #title>{{ route.meta.title ?? route.name }}</template>
    <template #subtitle>Phase 1 shell</template>
    <template #content>
      <p class="m-0">Feature UI arrives in later epics.</p>
      <Tag
        :value="route.fullPath"
        severity="contrast"
        class="mt-4 font-mono text-xs"
      />
    </template>
  </Card>
</template>