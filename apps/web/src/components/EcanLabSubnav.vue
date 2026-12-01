<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();

const items = [
  { label: "Configuration", name: "ecan-configure" as const },
  { label: "Reports", name: "ecan-reports" as const },
  { label: "Sessions", name: "ecan-sessions" as const },
  { label: "Turn trace", name: "ecan-turns" as const },
  { label: "Catalog", name: "ecan-catalog" as const },
];

const active = computed(() =>
  typeof route.name === "string" ? route.name : "",
);

function go(name: string) {
  if (route.name !== name) void router.push({ name });
}
</script>

<template>
  <nav
    class="flex flex-wrap items-center gap-2 rounded-border border border-surface bg-surface-0 px-3 py-2 dark:border-surface-600 dark:bg-surface-800"
    aria-label="ECAN lab"
  >
    <button
      v-for="item in items"
      :key="item.name"
      type="button"
      class="rounded-border px-3 py-1.5 text-sm transition-colors"
      :class="
        active === item.name
          ? 'bg-primary font-medium text-primary-contrast'
          : 'text-muted-color hover:bg-surface-100 hover:text-color dark:hover:bg-surface-700'
      "
      :aria-current="active === item.name ? 'page' : undefined"
      @click="go(item.name)"
    >
      {{ item.label }}
    </button>
  </nav>
</template>