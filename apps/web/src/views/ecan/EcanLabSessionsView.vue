<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Message from "primevue/message";
import type { OwmCheckpoint, OwmLedgerEvent, OwmTodo } from "@big-brain/shared";
import EcanLabPageIntro from "@/components/EcanLabPageIntro.vue";
import EcanLabPageLayout from "@/components/EcanLabPageLayout.vue";
import EcanLabSubnav from "@/components/EcanLabSubnav.vue";
import EcanLabSessionPicker from "@/components/EcanLabSessionPicker.vue";
import {
  fetchOwmCheckpoints,
  fetchOwmLedger,
  fetchOwmRollups,
  fetchOwmTodos,
  type OwmRollupRow,
} from "@/api/ecan";

const route = useRoute();
const sessionId = ref(
  typeof route.query.session === "string" ? route.query.session : "",
);
const activeTab = ref<"checkpoints" | "todos" | "ledger">("checkpoints");
const loading = ref(false);
const error = ref<string | null>(null);
const checkpoints = ref<OwmCheckpoint[]>([]);
const todos = ref<OwmTodo[]>([]);
const ledger = ref<OwmLedgerEvent[]>([]);
const rollups = ref<OwmRollupRow[]>([]);
const ready = ref(false);

async function load() {
  const id = sessionId.value.trim();
  if (!id) {
    error.value = "Select a chat tab.";
    return;
  }
  loading.value = true;
  error.value = null;
  checkpoints.value = [];
  todos.value = [];
  ledger.value = [];
  rollups.value = [];
  try {
    const [cp, td, lg, ru] = await Promise.all([
      fetchOwmCheckpoints(id),
      fetchOwmTodos(id),
      fetchOwmLedger(id),
      fetchOwmRollups(id),
    ]);
    checkpoints.value = cp.checkpoints;
    todos.value = td.todos;
    ledger.value = lg.events;
    rollups.value = ru.rollups;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load session";
  } finally {
    loading.value = false;
  }
}

watch(sessionId, () => {
  if (!ready.value || !sessionId.value.trim()) return;
  void load();
});

onMounted(() => {
  ready.value = true;
  if (sessionId.value.trim()) void load();
});

const tabs = [
  { id: "checkpoints" as const, label: "Checkpoints" },
  { id: "todos" as const, label: "Todos" },
  { id: "ledger" as const, label: "Ledger" },
];
</script>

<template>
  <EcanLabPageLayout>
    <EcanLabPageIntro>
      OWM state per chat tab: checkpoints, todos, and ledger. Pick the same tab you use in Chat
      — no copy/paste.
    </EcanLabPageIntro>
    <EcanLabSubnav />

    <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
      <template #title>Session browser</template>
      <template #content>
        <div class="mb-4 flex flex-wrap items-end gap-2">
          <EcanLabSessionPicker
            v-model="sessionId"
            input-id="ecan-owm-session"
          />
          <Button label="Reload" :loading="loading" @click="load" />
        </div>
        <Message v-if="error" severity="error" class="mb-3">{{ error }}</Message>

        <div class="mb-3 flex flex-wrap gap-2">
          <button
            v-for="t in tabs"
            :key="t.id"
            type="button"
            class="rounded-border px-3 py-1.5 text-sm"
            :class="
              activeTab === t.id
                ? 'bg-primary text-primary-contrast'
                : 'text-muted-color hover:bg-surface-100 dark:hover:bg-surface-700'
            "
            @click="activeTab = t.id"
          >
            {{ t.label }}
          </button>
        </div>

        <p
          v-if="activeTab === 'checkpoints' && rollups.length"
          class="mb-2 text-sm text-muted-color"
        >
          OWM rollups persisted: {{ rollups.length }}
          (turns {{ rollups[0]?.fromTurnIndex }}–{{ rollups[rollups.length - 1]?.toTurnIndex }})
        </p>
        <DataTable
          v-if="activeTab === 'checkpoints' && checkpoints.length"
          :value="checkpoints"
          size="small"
          striped-rows
          class="text-sm"
        >
          <Column field="turnIndex" header="Turn" />
          <Column field="planesActive" header="Planes">
            <template #body="{ data }">
              {{ (data as OwmCheckpoint).planesActive.join("+") }}
            </template>
          </Column>
          <Column field="provenance" header="Provenance" />
          <Column field="toolNamesUsed" header="Tools">
            <template #body="{ data }">
              {{ (data as OwmCheckpoint).toolNamesUsed.join(", ") || "—" }}
            </template>
          </Column>
          <Column field="lastUserMessage" header="User message">
            <template #body="{ data }">
              <span class="line-clamp-2">
                {{ (data as OwmCheckpoint).lastUserMessage }}
              </span>
            </template>
          </Column>
        </DataTable>
        <p
          v-else-if="activeTab === 'checkpoints' && !loading && !error && sessionId"
          class="m-0 text-sm text-muted-color"
        >
          No checkpoints yet.
        </p>

        <DataTable
          v-if="activeTab === 'todos' && todos.length"
          :value="todos"
          size="small"
          striped-rows
          class="text-sm"
        >
          <Column field="position" header="#" />
          <Column field="title" header="Title" />
          <Column field="detail" header="Detail" />
          <Column field="status" header="Status" />
          <Column field="provenance" header="Provenance" />
          <Column field="turnIndexCreated" header="Created turn" />
        </DataTable>
        <p
          v-else-if="activeTab === 'todos' && !loading && !error && sessionId"
          class="m-0 text-sm text-muted-color"
        >
          No todos — try “remind me to …” in chat or enable neural-memory MCP.
        </p>

        <DataTable
          v-if="activeTab === 'ledger' && ledger.length"
          :value="ledger"
          size="small"
          striped-rows
          class="text-sm"
        >
          <Column field="turnIndex" header="Turn" />
          <Column field="eventType" header="Event" />
          <Column field="createdAt" header="Time" />
          <Column field="payloadJson" header="Payload">
            <template #body="{ data }">
              <span class="line-clamp-2 font-mono text-xs">
                {{ (data as OwmLedgerEvent).payloadJson }}
              </span>
            </template>
          </Column>
        </DataTable>
        <p
          v-else-if="activeTab === 'ledger' && !loading && !error && sessionId"
          class="m-0 text-sm text-muted-color"
        >
          No ledger events yet.
        </p>
      </template>
    </Card>
  </EcanLabPageLayout>
</template>