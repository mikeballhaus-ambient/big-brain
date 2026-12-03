<script setup lang="ts">
import { computed } from "vue";
import type { PlaneManifest } from "@big-brain/shared";
import { episodicDisplayFromMessage } from "@/lib/chat-episodic-display";
import ChatMetaDisclosure from "@/components/ChatMetaDisclosure.vue";

const props = defineProps<{
  content: string;
  planeManifest?: PlaneManifest;
  episodicSnapshotText?: string;
  episodicInBand?: boolean;
}>();

const display = computed(() =>
  episodicDisplayFromMessage({
    content: props.content,
    planeManifest: props.planeManifest,
    episodicSnapshotText: props.episodicSnapshotText,
    episodicInBand: props.episodicInBand,
  }),
);

const suffix = computed(() => {
  if (!display.value) return undefined;
  if (display.value.inBand === true) return "in-band";
  if (display.value.inBand === false) return "full reply fallback";
  return undefined;
});
</script>

<template>
  <ChatMetaDisclosure
    v-if="display"
    show-label="Show turn memory"
    hide-label="Hide turn memory"
    :suffix="suffix"
  >
    {{ display.text }}
  </ChatMetaDisclosure>
</template>