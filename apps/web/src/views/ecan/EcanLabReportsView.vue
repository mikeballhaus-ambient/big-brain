<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import Button from "primevue/button";
import Card from "primevue/card";
import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Message from "primevue/message";
import Select from "primevue/select";
import EcanLabSessionPicker from "@/components/EcanLabSessionPicker.vue";
import EcanLabPageIntro from "@/components/EcanLabPageIntro.vue";
import EcanLabPageLayout from "@/components/EcanLabPageLayout.vue";
import EcanLabSubnav from "@/components/EcanLabSubnav.vue";
import { fetchEcanEffective, fetchNcpReport, type NcpReportResponse } from "@/api/ecan";
import { useChatSessionStore } from "@/composables/useChatSessionStore";

const route = useRoute();
const { sessions, refreshSessionList } = useChatSessionStore();
const sessionId = ref(
  typeof route.query.session === "string" ? route.query.session : "",
);
const skipNextSessionLoad = ref(true);
const assuranceFilter = ref<string | null>(null);
const compilerFilter = ref<string | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const report = ref<NcpReportResponse | null>(null);
const labAvailable = ref<boolean | null>(null);

async function loadReport() {
  loading.value = true;
  error.value = null;
  report.value = null;
  try {
    const data = await fetchNcpReport({
      sessionId: sessionId.value.trim() || undefined,
      limit: 200,
      assuranceProfile: assuranceFilter.value ?? undefined,
      compiler: compilerFilter.value ?? undefined,
    });
    report.value = data;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load report";
  } finally {
    loading.value = false;
  }
}

const assuranceOptions = [
  { label: "Any assurance", value: null },
  { label: "Standard", value: "standard" },
  { label: "High-assurance", value: "high-assurance" },
  { label: "Baseline", value: "baseline" },
];

const compilerOptions = [
  { label: "Any compiler", value: null },
  { label: "Orchestrator", value: "orchestrator" },
  { label: "P0", value: "p0" },
];

function exportJson() {
  if (!report.value) return;
  const blob = new Blob([JSON.stringify(report.value, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ecan-ncp-report.json";
  a.click();
  URL.revokeObjectURL(url);
}

function exportCsv() {
  if (!report.value?.turns.length) return;
  const header = [
    "sessionId",
    "turnIndex",
    "promptTokens",
    "outputTokens",
    "forwardPasses",
    "energyProxy",
    "compiler",
    "assuranceProfile",
    "createdAt",
  ];
  const lines = [
    header.join(","),
    ...report.value.turns.map((r) =>
      [
        r.sessionId,
        r.turnIndex,
        r.promptTokens,
        r.outputTokens ?? "",
        r.forwardPasses,
        r.energyProxy,
        r.compiler ?? "",
        r.assuranceProfile,
        r.createdAt,
      ].join(","),
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ecan-ncp-turns.csv";
  a.click();
  URL.revokeObjectURL(url);
}

watch(sessionId, () => {
  if (skipNextSessionLoad.value) {
    skipNextSessionLoad.value = false;
    return;
  }
  void loadReport();
});

function chatTabLabel(id: string): string {
  const s = sessions.value.find((x) => x.id === id);
  return s?.title?.trim() ? s.title : "Untitled chat tab";
}

onMounted(async () => {
  await refreshSessionList();
  try {
    const eff = await fetchEcanEffective();
    labAvailable.value = eff?.ecanReference ?? false;
  } catch {
    labAvailable.value = false;
  }
  await loadReport();
});

</script>

<template>
  <EcanLabPageLayout>
    <EcanLabPageIntro>
      NCP-E turn metrics stored when ECAN reference mode is on. Pick a chat tab from this browser
      (local Dexie) or view latest turns across all tabs.
    </EcanLabPageIntro>
    <EcanLabSubnav />

    <Message
      v-if="labAvailable === false"
      severity="warn"
      :closable="false"
      class="w-full"
    >
      ECAN reference is off — turn on <strong>ECAN reference</strong> under
      <router-link :to="{ name: 'ecan-configure' }" class="text-primary">
        ECAN lab → Configuration
      </router-link>
      .
    </Message>

    <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
      <template #title>NCP-E summary</template>
      <template #subtitle>
        <span class="block text-sm text-muted-color">
          Aggregates from stored chat turns (energy proxy, tokens, forward passes).
        </span>
      </template>
      <template #content>
        <div class="mb-4 flex flex-wrap items-end gap-2">
          <EcanLabSessionPicker
            v-model="sessionId"
            allow-all
            input-id="ecan-report-session"
          />
          <Button label="Load report" :loading="loading" @click="loadReport" />
        </div>
        <div class="mb-4 grid gap-3 sm:grid-cols-2">
          <Select
            v-model="assuranceFilter"
            :options="assuranceOptions"
            option-label="label"
            option-value="value"
            class="w-full"
            placeholder="Assurance"
          />
          <Select
            v-model="compilerFilter"
            :options="compilerOptions"
            option-label="label"
            option-value="value"
            class="w-full"
            placeholder="Compiler"
          />
        </div>

        <Message v-if="error" severity="error" class="mb-3">{{ error }}</Message>

        <div
          v-if="report"
          class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div class="rounded-border border border-surface p-3 dark:border-surface-600">
            <p class="m-0 text-xs text-muted-color">Turns</p>
            <p class="m-0 text-xl font-semibold text-color">{{ report.summary.turnCount }}</p>
          </div>
          <div class="rounded-border border border-surface p-3 dark:border-surface-600">
            <p class="m-0 text-xs text-muted-color">Total energy proxy</p>
            <p class="m-0 text-xl font-semibold text-color">
              {{ report.summary.totalEnergyProxy.toFixed(1) }}
            </p>
          </div>
          <div class="rounded-border border border-surface p-3 dark:border-surface-600">
            <p class="m-0 text-xs text-muted-color">Avg prompt tokens</p>
            <p class="m-0 text-xl font-semibold text-color">
              {{ report.summary.avgPromptTokens.toFixed(0) }}
            </p>
          </div>
          <div class="rounded-border border border-surface p-3 dark:border-surface-600">
            <p class="m-0 text-xs text-muted-color">Avg forward passes</p>
            <p class="m-0 text-xl font-semibold text-color">
              {{ report.summary.avgForwardPasses.toFixed(2) }}
            </p>
          </div>
        </div>

        <div
          v-if="report && report.turns.length > 0"
          class="mb-2 flex flex-wrap gap-2"
        >
          <Button label="Export JSON" severity="secondary" size="small" outlined @click="exportJson" />
          <Button label="Export CSV" severity="secondary" size="small" outlined @click="exportCsv" />
        </div>
        <DataTable
          v-if="report && report.turns.length > 0"
          :value="report.turns"
          size="small"
          striped-rows
          class="mt-4 text-sm"
        >
          <Column header="Chat tab">
            <template #body="{ data }">
              {{ chatTabLabel(data.sessionId) }}
            </template>
          </Column>
          <Column field="turnIndex" header="Turn" />
          <Column field="promptTokens" header="Prompt tok" />
          <Column field="outputTokens" header="Out tok" />
          <Column field="forwardPasses" header="Passes" />
          <Column field="energyProxy" header="Energy" />
          <Column field="assuranceProfile" header="Assurance" />
          <Column field="compiler" header="Compiler" />
        </DataTable>
        <p
          v-else-if="report && !loading"
          class="m-0 mt-3 text-sm text-muted-color"
        >
          No turns recorded yet — send a chat message with ECAN enabled.
        </p>
      </template>
    </Card>
  </EcanLabPageLayout>
</template>