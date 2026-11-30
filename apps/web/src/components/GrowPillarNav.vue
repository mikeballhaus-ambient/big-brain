<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

const props = defineProps<{
  current: 1 | 2;
  acquireDone?: boolean;
  ingestDone?: boolean;
}>();

const route = useRoute();
const router = useRouter();

const steps = computed(() => [
  {
    num: 1 as const,
    label: "Acquire",
    path: "/grow/acquire",
    done: props.acquireDone,
  },
  {
    num: 2 as const,
    label: "Ingest",
    path: "/grow/ingest",
    done: props.ingestDone,
  },
]);

function go(path: string) {
  if (route.path !== path) router.push(path);
}
</script>

<template>
  <nav
    class="flex flex-wrap items-center gap-2 rounded-border border border-surface bg-surface-0 px-3 py-2 dark:border-surface-600 dark:bg-surface-800"
    aria-label="Grow brain pillars"
  >
    <button
      v-for="step in steps"
      :key="step.num"
      type="button"
      class="flex items-center gap-1.5 rounded-border px-2 py-1 text-sm transition-colors"
      :class="
        step.num === current
          ? 'bg-primary text-primary-contrast'
          : step.done
            ? 'text-color hover:bg-surface-100 dark:hover:bg-surface-700'
            : 'text-muted-color hover:bg-surface-100 hover:text-color dark:hover:bg-surface-700'
      "
      :aria-current="step.num === current ? 'step' : undefined"
      @click="go(step.path)"
    >
      <span
        class="inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold"
        :class="
          step.num === current
            ? 'bg-primary-contrast text-primary'
            : step.done
              ? 'bg-green-500/20 text-green-700 dark:text-green-300'
              : 'bg-surface-200 dark:bg-surface-600'
        "
      >
        {{ step.done && step.num !== current ? "✓" : step.num }}
      </span>
      {{ step.label }}
    </button>
  </nav>
</template>