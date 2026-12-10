<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { faChevronDown, faChevronRight } from "@fortawesome/free-solid-svg-icons";
import type { OwmTodo } from "@big-brain/shared";
import { fetchSessionTodos } from "@/api/session-todos";

const props = defineProps<{
  sessionId: string;
  refreshToken?: number;
  overlayTo?: HTMLElement | null;
}>();

const todos = ref<OwmTodo[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

const open = ref(false);
const triggerRef = ref<HTMLElement | null>(null);
const dropdownPos = ref({ top: 40, left: 0, width: 0 });
const panelId = "chat-session-todos-panel";

const openTodos = computed(() =>
  todos.value.filter((t) => t.status === "pending" || t.status === "in_progress"),
);

const summaryLabel = computed(() => {
  if (loading.value) return "Loading…";
  if (error.value) return "Could not load";
  const n = openTodos.value.length;
  if (n === 0) return "No open todos";
  if (n === 1) return "1 open todo";
  return `${n} open todos`;
});

const canOverlay = computed(() => !!props.overlayTo);

/** Optional body text on todos (API field `detail`; MCP todo_add uses the same name). */
function todoDetail(t: OwmTodo): string | undefined {
  const d = t.detail?.trim();
  return d || undefined;
}

const expandedTodoIds = ref<Set<string>>(new Set());

function isTodoExpanded(id: string): boolean {
  return expandedTodoIds.value.has(id);
}

function toggleTodoExpanded(t: OwmTodo) {
  const detail = todoDetail(t);
  if (!detail) return;
  const next = new Set(expandedTodoIds.value);
  if (next.has(t.id)) next.delete(t.id);
  else next.add(t.id);
  expandedTodoIds.value = next;
}

function clearExpandedTodos() {
  expandedTodoIds.value = new Set();
}

const dropdownStyle = computed(() => ({
  top: `${dropdownPos.value.top}px`,
  left: `${dropdownPos.value.left}px`,
  width: `${dropdownPos.value.width}px`,
}));

async function load() {
  if (!props.sessionId.trim()) {
    todos.value = [];
    clearExpandedTodos();
    return;
  }
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchSessionTodos(props.sessionId);
    todos.value = res.todos;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load todos";
    todos.value = [];
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.sessionId,
  () => {
    clearExpandedTodos();
  },
);

watch(
  () => [props.sessionId, props.refreshToken] as const,
  () => {
    void load();
  },
);

onMounted(() => {
  void load();
});

function close() {
  open.value = false;
  clearExpandedTodos();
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
  <div class="relative min-w-0 flex-1 shrink-0" :class="{ 'z-[62]': open }">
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
        <span class="text-sm font-medium text-color">Session todos</span>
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
          aria-label="Session todos"
          class="bb-chat-todos-dropdown pointer-events-auto absolute z-[71] overflow-hidden border border-surface border-t-0 bg-surface-50 shadow-md dark:border-surface-600 dark:bg-surface-800"
          :style="dropdownStyle"
        >
          <div class="max-h-[min(18rem,42vh)] overflow-y-auto p-3">
            <p class="m-0 mb-3 text-xs text-muted-color">
              Open todos for this chat tab. Enable Session todos under Tools, or ask the agent to add
              reminders.
            </p>
            <p v-if="loading" class="m-0 text-sm text-muted-color">Loading…</p>
            <p v-else-if="error" class="m-0 text-sm text-red-600 dark:text-red-400">
              {{ error }}
            </p>
            <ul
              v-else-if="openTodos.length"
              class="m-0 list-none space-y-1.5 p-0 text-sm"
            >
              <li
                v-for="t in openTodos"
                :key="t.id"
                class="flex items-start gap-2 border-b border-surface pb-1.5 last:border-0 dark:border-surface-600"
              >
                <span
                  class="mt-0.5 shrink-0 rounded px-1 text-[10px] uppercase tracking-wide"
                  :class="
                    t.status === 'in_progress'
                      ? 'bg-primary/15 text-primary'
                      : 'bg-surface-100 text-muted-color dark:bg-surface-700'
                  "
                >
                  {{ t.status === "in_progress" ? "active" : "open" }}
                </span>
                <button
                  type="button"
                  class="min-w-0 flex-1 rounded-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                  :class="
                    todoDetail(t)
                      ? 'cursor-pointer hover:bg-surface-100/80 dark:hover:bg-surface-700/50'
                      : 'cursor-default'
                  "
                  :aria-expanded="todoDetail(t) ? isTodoExpanded(t.id) : undefined"
                  @click="toggleTodoExpanded(t)"
                >
                  <span class="flex items-start gap-1.5">
                    <FaIcon
                      v-if="todoDetail(t)"
                      :icon="faChevronRight"
                      class="mt-1 h-2.5 w-2.5 shrink-0 text-muted-color transition-transform duration-150"
                      :class="{ 'rotate-90': isTodoExpanded(t.id) }"
                      aria-hidden="true"
                    />
                    <span class="min-w-0 flex-1">
                      <span class="block text-color">{{ t.title }}</span>
                      <span
                        v-if="todoDetail(t) && isTodoExpanded(t.id)"
                        class="mt-0.5 block whitespace-pre-wrap text-xs text-muted-color"
                      >
                        {{ todoDetail(t) }}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            </ul>
            <p v-else class="m-0 text-sm text-muted-color">
              No open todos — enable Session todos MCP or say “remind me to …”.
            </p>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.bb-chat-todos-dropdown {
  border-bottom-left-radius: var(--p-content-border-radius, var(--p-border-radius-md, 6px));
  border-bottom-right-radius: var(--p-content-border-radius, var(--p-border-radius-md, 6px));
}
</style>