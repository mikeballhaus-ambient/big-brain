<script setup lang="ts">
import { faCircleInfo } from "@fortawesome/free-solid-svg-icons";

defineProps<{
  label: string;
  hint: string;
  forId?: string;
}>();
</script>

<template>
  <span class="mb-1 flex items-center gap-1.5">
    <label
      v-if="forId"
      :for="forId"
      class="text-sm font-medium text-color"
    >
      {{ label }}
    </label>
    <span v-else class="text-sm font-medium text-color">{{ label }}</span>
    <button
      v-tooltip.top="{
        value: hint,
        pt: { root: { class: 'max-w-xs text-sm leading-snug' } },
      }"
      type="button"
      class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0 text-muted-color hover:text-color"
      :aria-label="`What is ${label}?`"
    >
      <FaIcon :icon="faCircleInfo" class="text-xs" aria-hidden="true" />
    </button>
  </span>
</template>