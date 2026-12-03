<script setup lang="ts">
import Message from "primevue/message";
import type { ChatStreamFailureDisplay } from "@/lib/chat-stream-failure";

defineProps<{
  failure: ChatStreamFailureDisplay;
}>();
</script>

<template>
  <Message
    v-if="failure.kind === 'operational'"
    severity="error"
    :closable="false"
    class="w-full"
  >
    <p class="m-0 font-medium">Could not send</p>
    <p class="m-0 mt-1 text-sm">{{ failure.message }}</p>
  </Message>
  <Message
    v-else-if="failure.kind === 'assurance'"
    severity="warn"
    :closable="false"
    class="w-full"
  >
    <p class="m-0 font-medium">Assurance blocked this turn</p>
    <p class="m-0 mt-1 text-sm">
      Policy stopped the turn before tools or the model ran. Adjust chat tools,
      knowledge, or ECAN lab catalog / template, then try again.
    </p>
    <p class="m-0 mt-2 text-sm font-medium text-color">{{ failure.message }}</p>
    <p v-if="failure.riskCode" class="m-0 mt-1 text-xs text-muted-color">
      Risk code: {{ failure.riskCode }}
    </p>
  </Message>
  <Message
    v-else-if="failure.kind === 'supervisor'"
    severity="warn"
    :closable="false"
    class="w-full"
  >
    <p class="m-0 font-medium">Session paused — review</p>
    <p class="m-0 mt-1 text-sm">{{ failure.message }}</p>
  </Message>
</template>