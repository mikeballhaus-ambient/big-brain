<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import type { AttachedDatasetSummary } from "@big-brain/shared";
import Checkbox from "primevue/checkbox";
import ToggleSwitch from "primevue/toggleswitch";

const props = defineProps<{
  datasets: AttachedDatasetSummary[];
  enabledDatasetIds: string[];
  ragEnabled: boolean;
  loading?: boolean;
  overlayTo?: HTMLElement | null;
}>();

const emit = defineEmits<{
  "update:enabledDatasetIds": [ids: string[]];
  "update:ragEnabled": [on: boolean];
}>();

const open = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const dropdownPos = ref({ top: 40, left: 0, width: 0 });
const panelId = "chat-knowledge-panel";

const enabledSet = computed(() => new Set(props.enabledDatasetIds));

const summaryLabel = computed(() => {
  if (!props.datasets.length) return "No knowledge attached";
  const n = props.enabledDatasetIds.length;
  const total = props.datasets.length;
  if (!props.ragEnabled) return "Retrieval off";
  if (n === 0) return "No datasets selected";
  if (n === total) return `All ${total} dataset${total === 1 ? "" : "s"}`;
  return `${n} of ${total} datasets`;
});

const canOverlay = computed(() => !!props.overlayTo);

const dropdownStyle = computed(() => ({
  top: `${dropdownPos.value.top}px`,
  left: `${dropdownPos.value.left}px`,
  width: `${dropdownPos.value.width}px`,
}));

function isChecked(id: string): boolean {
  return enabledSet.value.has(id);
}

function setChecked(id: string, on: boolean) {
  const next = new Set(props.enabledDatasetIds);
  if (on) next.add(id);
  else next.delete(id);
  emit("update:enabledDatasetIds", [...next]);
}

function selectAll() {
  emit(
    "update:enabledDatasetIds",
    props.datasets.map((d) => d.id),
  );
}

function clearAll() {
  emit("update:enabledDatasetIds", []);
}

function close() {
  open.value = false;
}

function toggleOpen() {
  open.value = !open.value;
}

function measureDropdownPosition() {
  const trigger = triggerRef.value;
  const panel = props.overlayTo;
  if (!trigger || !panel) {
    dropdownPos.value = { top: 40, left: 0, width: trigger?.offsetWidth ?? 0 };
    return;
  }
  const tr = trigger.getBoundingClientRect();
  const pr = panel.getBoundingClientRect();
  dropdownPos.value = {
    top: tr.bottom - pr.top,
    left: tr.left - pr.left,
    width: tr.width,
  };
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") close();
}

watch(open, async (isOpen) => {
  if (isOpen) {
    await nextTick();
    measureDropdownPosition();
    document.addEventListener("keydown", onDocumentKeydown);
  } else {
    document.removeEventListener("keydown", onDocumentKeydown);
  }
});

onUnmounted(() => {
  document.removeEventListener("keydown", onDocumentKeydown);
});
</script>

<template>
  <div
    v-if="datasets.length > 0"
    class="bb-chat-knowledge-trigger relative min-w-0 flex-1 shrink-0"
    :class="{ 'z-[62]': open }"
  >
    <button
      ref="triggerRef"
      type="button"
      class="flex w-full items-center justify-between gap-2 border border-surface px-3 py-2 text-left transition-colors dark:border-surface-600"
      :class="
        open
          ? 'relative z-[62] rounded-t-border rounded-b-none border-b-transparent bg-surface-0 dark:bg-surface-900'
          : 'rounded-border bg-surface-0 hover:bg-surface-50 dark:bg-surface-900 dark:hover:bg-surface-800'
      "
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="toggleOpen"
    >
      <span class="min-w-0 truncate">
        <span class="text-sm font-medium text-color">Knowledge for this chat</span>
        <span class="ml-2 text-sm font-normal text-muted-color">{{ summaryLabel }}</span>
      </span>
      <FaIcon
        :icon="faChevronDown"
        class="h-3 w-3 shrink-0 text-muted-color transition-transform duration-200"
        :class="{ 'rotate-180': open }"
        aria-hidden="true"
      />
    </button>

    <Teleport v-if="open && canOverlay" :to="overlayTo!">
      <div class="bb-chat-knowledge-overlay pointer-events-none absolute inset-0 z-[70]">
        <div
          :id="panelId"
          role="region"
          aria-label="Knowledge for this chat"
          class="bb-chat-knowledge-dropdown pointer-events-auto absolute z-[71] overflow-hidden border border-surface border-t-0 bg-surface-50 shadow-md dark:border-surface-600 dark:bg-surface-800"
          :style="dropdownStyle"
        >
          <div class="max-h-[min(18rem,42vh)] overflow-y-auto p-3">
          <p class="m-0 mb-3 text-xs text-muted-color">
            Choose which attached datasets retrieval uses in this tab. Agent → Instructions still
            controls focus datasets and grounding for the whole agent.
          </p>
          <div
            class="mb-3 flex items-center justify-between gap-3 rounded-border border border-surface px-3 py-2 dark:border-surface-600"
          >
            <label class="text-sm text-color" for="chat-rag-enabled">Use retrieval</label>
            <ToggleSwitch
              input-id="chat-rag-enabled"
              :model-value="ragEnabled"
              :disabled="loading"
              @update:model-value="emit('update:ragEnabled', $event)"
            />
          </div>
          <ul class="m-0 flex list-none flex-col gap-2 p-0">
            <li
              v-for="ds in datasets"
              :key="ds.id"
              class="flex items-start gap-2 rounded-border border border-surface px-3 py-2 dark:border-surface-600"
            >
              <Checkbox
                :input-id="`chat-ds-${ds.id}`"
                :model-value="isChecked(ds.id)"
                :binary="true"
                :disabled="loading || !ragEnabled"
                @update:model-value="(v) => setChecked(ds.id, v === true)"
              />
              <label class="min-w-0 flex-1 cursor-pointer text-sm" :for="`chat-ds-${ds.id}`">
                <span class="font-medium text-color">{{ ds.name }}</span>
                <span class="block text-xs text-muted-color">
                  {{ ds.chunkCount }} chunk{{ ds.chunkCount === 1 ? "" : "s" }}
                  <span v-if="ds.status !== 'ready'"> · {{ ds.status }}</span>
                </span>
              </label>
            </li>
          </ul>
          <div class="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              class="text-xs text-primary hover:underline disabled:opacity-50"
              :disabled="loading || !ragEnabled"
              @click="selectAll"
            >
              Select all
            </button>
            <span class="text-xs text-muted-color" aria-hidden="true">·</span>
            <button
              type="button"
              class="text-xs text-primary hover:underline disabled:opacity-50"
              :disabled="loading || !ragEnabled"
              @click="clearAll"
            >
              Clear all
            </button>
          </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.bb-chat-knowledge-dropdown {
  border-bottom-left-radius: var(--p-content-border-radius, var(--p-border-radius-md, 6px));
  border-bottom-right-radius: var(--p-content-border-radius, var(--p-border-radius-md, 6px));
}
</style>