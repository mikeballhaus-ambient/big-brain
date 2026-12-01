<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Select from "primevue/select";
import { useChatSessionStore } from "@/composables/useChatSessionStore";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    /** Show “All chat tabs” option (Reports only). */
    allowAll?: boolean;
    inputId?: string;
  }>(),
  { allowAll: false, inputId: "ecan-lab-session" },
);

const emit = defineEmits<{ "update:modelValue": [value: string] }>();

const router = useRouter();
const { sessions, refreshSessionList } = useChatSessionStore();

const sessionOptions = computed(() => {
  const opts: { label: string; value: string }[] = [];
  if (props.allowAll) {
    opts.push({ label: "All chat tabs (latest turns)", value: "" });
  }
  for (const s of sessions.value) {
    opts.push({
      label: s.title?.trim() ? s.title : "Untitled chat tab",
      value: s.id,
    });
  }
  return opts;
});

const selected = computed({
  get: () => props.modelValue,
  set: (v: string) => emit("update:modelValue", v),
});

function openInChat() {
  const id = props.modelValue.trim();
  if (!id) return;
  void router.push({ name: "chat-session", params: { sessionId: id } });
}

onMounted(async () => {
  await refreshSessionList();
  if (props.modelValue) return;
  if (props.allowAll) return;
  if (sessions.value[0]) {
    emit("update:modelValue", sessions.value[0]!.id);
  }
});
</script>

<template>
  <div class="flex min-w-[16rem] flex-1 flex-col gap-2">
    <label class="text-sm font-medium" :for="inputId">Chat tab</label>
    <Select
      :id="inputId"
      v-model="selected"
      :options="sessionOptions"
      option-label="label"
      option-value="value"
      class="w-full"
      :placeholder="
        sessions.length ? 'Select a chat tab' : 'No local chat tabs yet'
      "
      :disabled="!sessions.length && !allowAll"
    />
    <p v-if="sessions.length === 0" class="m-0 text-xs text-muted-color">
      Open <strong>Chat</strong> and send at least one message on a tab — then return here.
    </p>
    <Button
      v-else-if="modelValue"
      label="Open this tab in Chat"
      severity="secondary"
      size="small"
      text
      class="!px-0 self-start"
      @click="openInChat"
    />
  </div>
</template>