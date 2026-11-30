<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{
  content: string;
}>();

const parsed = computed(() => {
  const text = props.content.trim();
  if (!text) return { kind: "empty" as const };
  const lines = text.split(/\n/);
  const numbered = lines
    .map((l) => l.trim())
    .filter((l) => /^\d+\.\s+/.test(l));
  if (numbered.length >= 2 && numbered.length >= lines.filter(Boolean).length * 0.4) {
    return {
      kind: "ol" as const,
      items: numbered.map((l) => l.replace(/^\d+\.\s+/, "")),
    };
  }
  return { kind: "text" as const, text: props.content };
});
</script>

<template>
  <ol v-if="parsed.kind === 'ol'" class="m-0 list-decimal space-y-1.5 pl-5">
    <li v-for="(item, i) in parsed.items" :key="i" class="pl-0.5">{{ item }}</li>
  </ol>
  <template v-else-if="parsed.kind === 'text'">{{ parsed.text }}</template>
</template>