<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import type { McpServerConfig } from "@big-brain/shared";
import Checkbox from "primevue/checkbox";
import ToggleSwitch from "primevue/toggleswitch";

const props = defineProps<{
  servers: McpServerConfig[];
  enabledMcpServerIds: string[];
  mcpToolsEnabled: boolean;
  loading?: boolean;
  overlayTo?: HTMLElement | null;
}>();

const emit = defineEmits<{
  "update:enabledMcpServerIds": [ids: string[]];
  "update:mcpToolsEnabled": [on: boolean];
}>();

const open = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const dropdownPos = ref({ top: 40, left: 0, width: 0 });
const panelId = "chat-mcp-tools-panel";

const enabledSet = computed(() => new Set(props.enabledMcpServerIds));

const summaryLabel = computed(() => {
  if (!props.servers.length) return "No MCP servers";
  const n = props.enabledMcpServerIds.length;
  const total = props.servers.length;
  if (!props.mcpToolsEnabled) return "MCP tools off";
  if (n === 0) return "No servers selected";
  if (n === total) return `All ${total} server${total === 1 ? "" : "s"}`;
  return `${n} of ${total} servers`;
});

const canOverlay = computed(() => !!props.overlayTo);

const dropdownStyle = computed(() => ({
  top: `${dropdownPos.value.top}px`,
  left: `${dropdownPos.value.left}px`,
  width: `${dropdownPos.value.width}px`,
}));

function setChecked(id: string, on: boolean) {
  const next = new Set(props.enabledMcpServerIds);
  if (on) next.add(id);
  else next.delete(id);
  emit("update:enabledMcpServerIds", [...next]);
}

function selectAll() {
  emit(
    "update:enabledMcpServerIds",
    props.servers.map((s) => s.id),
  );
}

function clearAll() {
  emit("update:enabledMcpServerIds", []);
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
    v-if="servers.length > 0"
    class="relative min-w-0 flex-1 shrink-0"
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
        <span class="text-sm font-medium text-color">Tools for this chat</span>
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
      <div class="pointer-events-none absolute inset-0 z-[70]">
        <div
          :id="panelId"
          role="region"
          aria-label="Tools for this chat"
          class="bb-chat-mcp-dropdown pointer-events-auto absolute z-[71] overflow-hidden border border-surface border-t-0 bg-surface-50 shadow-md dark:border-surface-600 dark:bg-surface-800"
          :style="dropdownStyle"
        >
          <div class="max-h-[min(18rem,42vh)] overflow-y-auto p-3">
            <p class="m-0 mb-3 text-xs text-muted-color">
              Choose which MCP servers the agent may call in this tab. Configure servers under
              Tools &amp; MCP.
            </p>
            <div
              class="mb-3 flex items-center justify-between gap-3 rounded-border border border-surface px-3 py-2 dark:border-surface-600"
            >
              <label class="text-sm text-color" for="chat-mcp-enabled">Use MCP tools</label>
              <ToggleSwitch
                input-id="chat-mcp-enabled"
                :model-value="mcpToolsEnabled"
                :disabled="loading"
                @update:model-value="emit('update:mcpToolsEnabled', $event)"
              />
            </div>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
              <li
                v-for="server in servers"
                :key="server.id"
                class="flex items-start gap-2 rounded-border border border-surface px-3 py-2 dark:border-surface-600"
              >
                <Checkbox
                  :input-id="`chat-mcp-${server.id}`"
                  :model-value="enabledSet.has(server.id)"
                  :binary="true"
                  :disabled="loading || !mcpToolsEnabled"
                  @update:model-value="(v) => setChecked(server.id, v === true)"
                />
                <label
                  class="min-w-0 flex-1 cursor-pointer text-sm"
                  :for="`chat-mcp-${server.id}`"
                >
                  <span class="font-medium text-color">{{ server.name }}</span>
                  <span class="block truncate font-mono text-xs text-muted-color">
                    {{ server.command }} {{ (server.args ?? []).join(" ") }}
                  </span>
                </label>
              </li>
            </ul>
            <div class="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                class="text-xs text-primary hover:underline disabled:opacity-50"
                :disabled="loading || !mcpToolsEnabled"
                @click="selectAll"
              >
                Select all
              </button>
              <span class="text-xs text-muted-color" aria-hidden="true">·</span>
              <button
                type="button"
                class="text-xs text-primary hover:underline disabled:opacity-50"
                :disabled="loading || !mcpToolsEnabled"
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
.bb-chat-mcp-dropdown {
  border-bottom-left-radius: var(--p-content-border-radius, var(--p-border-radius-md, 6px));
  border-bottom-right-radius: var(--p-content-border-radius, var(--p-border-radius-md, 6px));
}
</style>