<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import { fetchChatPromptDebug } from "@/api/ecan";

const props = defineProps<{
  sessionId: string;
  turnId: string;
}>();

type PromptDebugView = "dump" | "owm" | null;

const view = ref<PromptDebugView>(null);
const loadingView = ref<Exclude<PromptDebugView, null> | null>(null);
const fullText = ref<string | null>(null);
const owmSection = ref<string | null>(null);
const projectedUsers = ref<string[] | null>(null);
const error = ref<string | null>(null);

async function ensureLoaded(): Promise<boolean> {
  if (fullText.value != null) return true;
  loadingView.value = view.value === "owm" ? "owm" : "dump";
  try {
    const data = await fetchChatPromptDebug(props.sessionId, props.turnId);
    fullText.value = data.text;
    owmSection.value = data.owmSection ?? null;
    projectedUsers.value = data.projectedUserMessages ?? null;
    error.value = null;
    return true;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Failed to load prompt debug";
    return false;
  } finally {
    loadingView.value = null;
  }
}

async function toggle(next: Exclude<PromptDebugView, null>) {
  if (view.value === next) {
    view.value = null;
    return;
  }
  loadingView.value = next;
  const ok = await ensureLoaded();
  if (!ok) {
    loadingView.value = null;
    return;
  }
  view.value = next;
  loadingView.value = null;
}

const panelText = computed(() => {
  if (!fullText.value) return "";
  if (view.value === "owm") {
    if (owmSection.value?.trim()) return owmSection.value;
    if (projectedUsers.value?.length) {
      return projectedUsers.value.length === 1
        ? projectedUsers.value[0]!
        : projectedUsers.value.join(
            "\n\n---\n[after last tool turn — Session status / next action]\n---\n\n",
          );
    }
    return "(No OWM projection section found in this turn dump.)";
  }
  return fullText.value;
});

async function copyPanel() {
  const text = panelText.value;
  if (!text.trim()) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* ignore */
  }
}
</script>

<template>
  <div class="m-0 mt-2 border-t border-surface pt-2 dark:border-surface-600">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        type="button"
        :label="view === 'dump' ? 'Hide prompt dump' : 'Show prompt dump'"
        link
        size="small"
        class="!h-auto !p-0 text-xs !text-primary"
        :loading="loadingView === 'dump'"
        @click="toggle('dump')"
      />
      <Button
        type="button"
        :label="view === 'owm' ? 'Hide OWM projection' : 'Show OWM projection'"
        link
        size="small"
        class="!h-auto !p-0 text-xs !text-primary"
        :loading="loadingView === 'owm'"
        @click="toggle('owm')"
      />
      <Button
        v-if="view"
        type="button"
        label="Copy"
        link
        size="small"
        class="!h-auto !p-0 text-xs !text-muted-color"
        @click="copyPanel"
      />
    </div>
    <p v-if="error" class="m-0 mt-2 text-xs text-red-600 dark:text-red-400">
      {{ error }}
    </p>
    <pre
      v-if="view && panelText"
      class="bb-chat-meta-panel m-0 mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-border border border-surface bg-surface-0 p-2 text-xs text-color dark:border-surface-600 dark:bg-surface-900"
    >{{ panelText }}</pre>
  </div>
</template>
