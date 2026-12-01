<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Button from "primevue/button";
import Card from "primevue/card";
import Message from "primevue/message";
import Select from "primevue/select";
import EcanLabPageIntro from "@/components/EcanLabPageIntro.vue";
import EcanLabPageLayout from "@/components/EcanLabPageLayout.vue";
import EcanLabSubnav from "@/components/EcanLabSubnav.vue";
import EcanLabSessionPicker from "@/components/EcanLabSessionPicker.vue";
import { useChatSessionStore } from "@/composables/useChatSessionStore";
import {
  fetchOwmCheckpoints,
  fetchOwmTurnTrace,
  type OwmTurnTraceResponse,
} from "@/api/ecan";

const route = useRoute();
const router = useRouter();
const { sessions, refreshSessionList } = useChatSessionStore();

const sessionId = ref(
  typeof route.query.session === "string" ? route.query.session : "",
);
const turnIndex = ref<number | null>(
  typeof route.query.turn === "string"
    ? Number.parseInt(route.query.turn, 10)
    : null,
);
const loading = ref(false);
const loadingTurns = ref(false);
const error = ref<string | null>(null);
const trace = ref<OwmTurnTraceResponse | null>(null);
const ready = ref(false);
const turnOptions = ref<Array<{ label: string; value: number }>>([]);

const hasSession = computed(() => sessionId.value.trim().length > 0);
const hasTurnChoices = computed(() => turnOptions.value.length > 0);

const sessionTitle = computed(() => {
  const s = sessions.value.find((x) => x.id === sessionId.value);
  return s?.title?.trim() || "Selected chat tab";
});

function snippet(text: string | undefined, max = 60): string {
  const t = text?.trim() ?? "";
  if (!t) return "(no user message)";
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

async function loadTurnOptions() {
  const id = sessionId.value.trim();
  if (!id) {
    turnOptions.value = [];
    turnIndex.value = null;
    return;
  }
  loadingTurns.value = true;
  try {
    const data = await fetchOwmCheckpoints(id);
    turnOptions.value = data.checkpoints.map((c) => ({
      label: `Turn ${c.turnIndex}: ${snippet(c.lastUserMessage)}`,
      value: c.turnIndex,
    }));
    if (turnOptions.value.length === 0) {
      turnIndex.value = null;
      return;
    }
    const valid = new Set(turnOptions.value.map((o) => o.value));
    if (turnIndex.value === null || !valid.has(turnIndex.value)) {
      turnIndex.value = turnOptions.value[turnOptions.value.length - 1]!.value;
    }
  } catch {
    turnOptions.value = [];
    turnIndex.value = null;
  } finally {
    loadingTurns.value = false;
  }
}

async function loadTrace() {
  const id = sessionId.value.trim();
  if (!id || turnIndex.value === null) return;
  loading.value = true;
  error.value = null;
  trace.value = null;
  try {
    trace.value = await fetchOwmTurnTrace(id, turnIndex.value);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load turn trace";
  } finally {
    loading.value = false;
  }
}

function syncRouteQuery() {
  if (!ready.value) return;
  const id = sessionId.value.trim();
  const query: Record<string, string> = {};
  if (id) query.session = id;
  if (turnIndex.value !== null) query.turn = String(turnIndex.value);
  void router.replace({ name: "ecan-turns", query });
}

watch(sessionId, async () => {
  trace.value = null;
  error.value = null;
  await loadTurnOptions();
  syncRouteQuery();
});

watch(turnIndex, () => {
  syncRouteQuery();
  if (!ready.value || !sessionId.value.trim() || turnIndex.value === null) return;
  void loadTrace();
});

onMounted(async () => {
  await refreshSessionList();
  ready.value = true;
  if (sessionId.value.trim()) {
    await loadTurnOptions();
    if (turnIndex.value !== null) void loadTrace();
  }
});
</script>

<template>
  <EcanLabPageLayout>
    <EcanLabPageIntro>
      Drill into **one turn** on a chat tab: OWM checkpoint, todo delta, and ledger slice.
      Each turn corresponds to a checkpoint (created when you chat with ECAN reference on).
      Use **Sessions** to browse every checkpoint on a tab; here you pick a single turn to inspect.
    </EcanLabPageIntro>
    <EcanLabSubnav />

    <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
      <template #title>Turn trace</template>
      <template #content>
        <div class="mb-4 space-y-4">
          <div>
            <p class="m-0 mb-2 text-xs font-medium uppercase tracking-wide text-muted-color">
              1 · Chat tab
            </p>
            <EcanLabSessionPicker
              v-model="sessionId"
              input-id="ecan-turn-session"
            />
          </div>

          <div v-if="hasSession">
            <p class="m-0 mb-2 text-xs font-medium uppercase tracking-wide text-muted-color">
              2 · Turn
            </p>
            <p class="m-0 mb-2 text-xs text-muted-color">
              One option per checkpoint on this tab (newest last). Trace loads when you pick a turn.
            </p>
            <Select
              id="ecan-turn-select"
              v-model="turnIndex"
              :options="turnOptions"
              option-label="label"
              option-value="value"
              class="w-full max-w-xl"
              :loading="loadingTurns"
              :disabled="!hasTurnChoices"
              placeholder="Select a turn"
            />
          </div>
        </div>

        <Message
          v-if="hasSession && !loadingTurns && !hasTurnChoices"
          severity="info"
          :closable="false"
          class="mb-3 w-full"
        >
          This tab has no checkpoints yet. Open it in
          <strong>Chat</strong>, turn on ECAN reference if needed, send at least one message, then
          return here — or browse
          <router-link
            :to="{ name: 'ecan-sessions', query: { session: sessionId } }"
            class="text-primary font-medium"
          >
            Sessions
          </router-link>
          once data appears.
        </Message>

        <Message v-if="error" severity="error" class="mb-3">{{ error }}</Message>

        <p
          v-else-if="loading"
          class="m-0 mb-3 text-sm text-muted-color"
        >
          Loading turn trace…
        </p>

        <div v-if="trace" class="space-y-4 text-sm">
          <div class="flex flex-wrap items-center gap-2">
            <p class="m-0 text-muted-color">
              {{ sessionTitle }} · turn {{ trace.turnIndex }} ·
              {{ trace.turnCount }} checkpoint(s) on this tab
            </p>
            <Button
              label="Refresh trace"
              size="small"
              severity="secondary"
              text
              :loading="loading"
              @click="loadTrace"
            />
          </div>
          <section v-if="trace.checkpoint">
            <h3 class="mb-2 text-base font-medium">Checkpoint</h3>
            <pre
              class="max-h-64 overflow-auto rounded-border bg-surface-100 p-3 text-xs dark:bg-surface-900"
              >{{ JSON.stringify(trace.checkpoint, null, 2) }}</pre
            >
          </section>
          <section>
            <h3 class="mb-2 text-base font-medium">Todo delta</h3>
            <p class="m-0 text-muted-color">
              Created: {{ trace.todoDelta.created.length }} · Updated:
              {{ trace.todoDelta.updated.length }}
            </p>
          </section>
          <section>
            <h3 class="mb-2 text-base font-medium">Ledger (this turn)</h3>
            <pre
              class="max-h-48 overflow-auto rounded-border bg-surface-100 p-3 text-xs dark:bg-surface-900"
              >{{ JSON.stringify(trace.ledger, null, 2) }}</pre
            >
          </section>
        </div>
      </template>
    </Card>
  </EcanLabPageLayout>
</template>