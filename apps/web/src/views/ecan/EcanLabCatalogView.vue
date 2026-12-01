<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Message from "primevue/message";
import EcanLabPageIntro from "@/components/EcanLabPageIntro.vue";
import EcanLabPageLayout from "@/components/EcanLabPageLayout.vue";
import EcanLabSubnav from "@/components/EcanLabSubnav.vue";
import Button from "primevue/button";
import {
  deleteDatasetCatalogRow,
  deleteMcpCatalogRow,
  fetchCompetenceCatalog,
  type CompetenceCatalogResponse,
} from "@/api/ecan";
import { fetchDatasets } from "@/api/datasets";
import { fetchMcpServers } from "@/api/mcp-servers";
import type { Dataset, McpServerConfig } from "@big-brain/shared";
import EcanLabMcpCatalogDialog, {
  type McpCatalogDialogInitial,
} from "@/components/EcanLabMcpCatalogDialog.vue";
import EcanLabDatasetCatalogDialog, {
  type DatasetCatalogDialogInitial,
} from "@/components/EcanLabDatasetCatalogDialog.vue";
import EcanLabProgramTemplatesPanel from "@/components/EcanLabProgramTemplatesPanel.vue";

type CatalogTab = "mcp" | "datasets" | "templates";

const route = useRoute();
const router = useRouter();

const loading = ref(true);
const error = ref<string | null>(null);
const catalog = ref<CompetenceCatalogResponse | null>(null);
function tabFromQuery(): CatalogTab {
  const q = route.query.tab;
  if (q === "datasets" || q === "templates") return q;
  return "mcp";
}

const activeTab = ref<CatalogTab>(tabFromQuery());

const mcpDialogVisible = ref(false);
const mcpDialogMode = ref<"create" | "edit">("create");
const mcpDialogInitial = ref<McpCatalogDialogInitial | null>(null);

const datasetDialogVisible = ref(false);
const datasetDialogMode = ref<"create" | "edit">("create");
const datasetDialogInitial = ref<DatasetCatalogDialogInitial | null>(null);

const allCompetenceIds = computed(() => {
  if (!catalog.value) return [] as string[];
  return [
    ...catalog.value.mcpServers.map((r) => r.competenceId),
    ...catalog.value.datasets.map((r) => r.competenceId),
    ...catalog.value.programTemplates.map((r) => r.competenceId),
  ];
});

const catalogedMcpServerIds = computed(() =>
  catalog.value?.mcpServers.map((r) => r.mcpServerId) ?? [],
);

const catalogedDatasetIds = computed(() =>
  catalog.value?.datasets.map((r) => r.datasetId) ?? [],
);

const companionMcpServers = ref<McpServerConfig[]>([]);
const companionDatasets = ref<Dataset[]>([]);

/** Strip trailing “(…)” so seed labels like “(sample)” match Companion names. */
function normalizeResourceLabel(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/g, "")
    .trim();
}

function mcpCompanionRow(
  row: CompetenceCatalogResponse["mcpServers"][number],
): McpServerConfig | undefined {
  return companionMcpServers.value.find((s) => s.id === row.mcpServerId);
}

function datasetCompanionRow(
  row: CompetenceCatalogResponse["datasets"][number],
): Dataset | undefined {
  return companionDatasets.value.find((d) => d.id === row.datasetId);
}

const unregisteredMcpServers = computed(() => {
  const registered = catalog.value?.mcpServers ?? [];
  return companionMcpServers.value.filter((s) => {
    if (catalogedMcpServerIds.value.includes(s.id)) return false;
    const norm = normalizeResourceLabel(s.name);
    return !registered.some((c) => normalizeResourceLabel(c.name) === norm);
  });
});

const unregisteredDatasets = computed(() => {
  const registered = catalog.value?.datasets ?? [];
  return companionDatasets.value.filter((d) => {
    if (catalogedDatasetIds.value.includes(d.id)) return false;
    const norm = normalizeResourceLabel(d.name);
    return !registered.some((c) => normalizeResourceLabel(c.name) === norm);
  });
});

const orphanedDatasetCompetences = computed(() =>
  (catalog.value?.datasets ?? []).filter((c) => !datasetCompanionRow(c)),
);

const unsignedMcpCount = computed(() => unregisteredMcpServers.value.length);

const unsignedDatasetCount = computed(() => unregisteredDatasets.value.length);

const mcpCreatePresetId = ref<string | null>(null);
const datasetCreatePresetId = ref<string | null>(null);

async function reloadCatalog() {
  loading.value = true;
  error.value = null;
  try {
    const [catalogData, mcps, datasets] = await Promise.all([
      fetchCompetenceCatalog(),
      fetchMcpServers().catch(() => [] as McpServerConfig[]),
      fetchDatasets().catch(() => [] as Dataset[]),
    ]);
    catalog.value = catalogData;
    companionMcpServers.value = mcps;
    companionDatasets.value = datasets;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load catalog";
  } finally {
    loading.value = false;
  }
}

function selectTab(id: CatalogTab) {
  activeTab.value = id;
  const nextQuery = id === "mcp" ? {} : { tab: id };
  if (route.query.tab !== nextQuery.tab) {
    void router.replace({ name: "ecan-catalog", query: nextQuery });
  }
}

watch(
  () => route.query.tab,
  () => {
    activeTab.value = tabFromQuery();
  },
);

onMounted(() => {
  activeTab.value = tabFromQuery();
  void reloadCatalog();
});

function openCreateMcp(preset?: McpServerConfig) {
  mcpDialogMode.value = "create";
  mcpDialogInitial.value = null;
  mcpCreatePresetId.value = preset?.id ?? null;
  mcpDialogVisible.value = true;
}

function openEditMcp(row: CompetenceCatalogResponse["mcpServers"][number]) {
  mcpDialogMode.value = "edit";
  mcpDialogInitial.value = {
    competenceId: row.competenceId,
    name: row.name,
    mcpServerId: row.mcpServerId,
  };
  mcpDialogVisible.value = true;
}

async function removeMcp(row: CompetenceCatalogResponse["mcpServers"][number]) {
  if (!confirm(`Remove MCP competence “${row.name}”?`)) return;
  try {
    await deleteMcpCatalogRow(row.competenceId);
    await reloadCatalog();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Delete failed";
  }
}

function openCreateDataset(preset?: Dataset) {
  datasetDialogMode.value = "create";
  datasetDialogInitial.value = null;
  datasetCreatePresetId.value = preset?.id ?? null;
  datasetDialogVisible.value = true;
}

function openEditDataset(row: CompetenceCatalogResponse["datasets"][number]) {
  datasetDialogMode.value = "edit";
  datasetDialogInitial.value = {
    competenceId: row.competenceId,
    name: row.name,
    datasetId: row.datasetId,
  };
  datasetDialogVisible.value = true;
}

async function removeDataset(row: CompetenceCatalogResponse["datasets"][number]) {
  if (!confirm(`Remove dataset competence “${row.name}”?`)) return;
  try {
    await deleteDatasetCatalogRow(row.competenceId);
    await reloadCatalog();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Delete failed";
  }
}

const tabs: Array<{ id: CatalogTab; label: string }> = [
  { id: "mcp", label: "MCP competences" },
  { id: "datasets", label: "Dataset competences" },
  { id: "templates", label: "Program templates" },
];

</script>

<template>
  <EcanLabPageLayout>
    <EcanLabPageIntro>
      **Competences** are HMAC-signed catalog rows (not the MCP/dataset runtime itself).
      Companion configures servers and data; this page registers MCP, dataset, and
      program template competences for high-assurance.
    </EcanLabPageIntro>
    <EcanLabSubnav />

    <Message v-if="error" severity="error" class="w-full">{{ error }}</Message>

    <Card
      v-else-if="catalog"
      class="bb-card-titled shadow-none dark:border dark:border-surface-700"
    >
      <template #title>Competence catalog v{{ catalog.version }}</template>
      <template #content>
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
            @click="selectTab(t.id)"
          >
            {{ t.label }}
          </button>
        </div>

        <template v-if="activeTab === 'mcp'">
          <p class="m-0 mb-3 text-sm text-muted-color">
            Each row is an MCP <strong>competence</strong>. Shipped presets are already in the
            catalog after first API seed. Companion <strong>MCP servers</strong> only need a
            new competence when you add a server that is not listed here.
          </p>
          <div v-if="unsignedMcpCount > 0" class="mb-3">
            <Button
              label="Add MCP competence"
              size="small"
              outlined
              @click="openCreateMcp"
            />
            <span class="ml-2 text-xs text-muted-color">
              {{ unsignedMcpCount }} Companion server(s) not registered yet
            </span>
          </div>
          <p v-else class="m-0 mb-3 text-sm text-muted-color">
            All Companion MCP servers already have competences here. Add a server under
            <router-link :to="{ name: 'mcp-servers' }" class="text-primary">
              MCP servers
            </router-link>
            first if you need another.
          </p>
          <h3 class="mb-2 text-sm font-medium text-color">Registered</h3>
          <DataTable
            v-if="catalog.mcpServers.length"
            :value="catalog.mcpServers"
            size="small"
            striped-rows
            class="mb-4 text-sm"
            :loading="loading"
          >
            <Column field="name" header="Competence label" />
            <Column header="Companion link">
              <template #body="{ data }">
                <span
                  v-if="mcpCompanionRow(data)"
                  class="text-xs text-muted-color"
                >
                  {{ mcpCompanionRow(data)!.name }}
                </span>
                <span v-else class="text-xs text-amber-600 dark:text-amber-400">
                  Orphan (id not in Companion)
                </span>
              </template>
            </Column>
            <Column header="Actions">
              <template #body="{ data }">
                <div class="flex flex-wrap gap-1">
                  <Button
                    label="Edit"
                    size="small"
                    text
                    @click="openEditMcp(data)"
                  />
                  <Button
                    label="Delete"
                    size="small"
                    severity="danger"
                    text
                    @click="removeMcp(data)"
                  />
                </div>
              </template>
            </Column>
          </DataTable>
          <p v-else-if="!loading" class="m-0 mb-4 text-sm text-muted-color">
            No MCP competences registered yet.
          </p>

          <template v-if="unregisteredMcpServers.length">
            <h3 class="mb-2 text-sm font-medium text-color">Unregistered (Companion)</h3>
            <p class="m-0 mb-2 text-xs text-muted-color">
              These MCP servers exist in Companion but have no competence for high-assurance.
            </p>
            <DataTable
              :value="unregisteredMcpServers"
              size="small"
              striped-rows
              class="text-sm"
            >
              <Column field="name" header="MCP server" />
              <Column header="Status">
                <template #body>
                  <span class="text-xs text-amber-600 dark:text-amber-400">Unregistered</span>
                </template>
              </Column>
              <Column header="Actions">
                <template #body="{ data }">
                  <Button
                    label="Register competence"
                    size="small"
                    text
                    @click="openCreateMcp(data)"
                  />
                </template>
              </Column>
            </DataTable>
          </template>
        </template>

        <template v-else-if="activeTab === 'datasets'">
          <p class="m-0 mb-3 text-sm text-muted-color">
            Each row is a dataset <strong>competence</strong> for high-assurance retrieve, linked to
            a Companion <strong>dataset id</strong>. Register competences for datasets that are not
            listed here.
          </p>
          <Message
            v-if="orphanedDatasetCompetences.length"
            severity="warn"
            :closable="false"
            class="mb-3 w-full"
          >
            {{ orphanedDatasetCompetences.length }} competence row(s) have no matching Companion
            dataset. High-assurance uses the competence’s id — remove or edit the row, or use
            <strong>Register competence</strong> on the dataset you intend to use.
          </Message>
          <div v-if="unsignedDatasetCount > 0" class="mb-3">
            <Button
              label="Add dataset competence"
              size="small"
              outlined
              @click="openCreateDataset"
            />
            <span class="ml-2 text-xs text-muted-color">
              {{ unsignedDatasetCount }} Companion dataset(s) not registered yet
            </span>
          </div>
          <p v-else class="m-0 mb-3 text-sm text-muted-color">
            All Companion datasets already have competences here.
          </p>
          <h3 class="mb-2 text-sm font-medium text-color">Registered</h3>
          <DataTable
            v-if="catalog.datasets.length"
            :value="catalog.datasets"
            size="small"
            striped-rows
            class="mb-4 text-sm"
          >
            <Column field="name" header="Competence label" />
            <Column header="Companion link">
              <template #body="{ data }">
                <span
                  v-if="datasetCompanionRow(data)"
                  class="text-xs text-muted-color"
                >
                  {{ datasetCompanionRow(data)!.name }}
                </span>
                <span v-else class="text-xs text-amber-600 dark:text-amber-400">
                  Orphan (id not in Companion)
                </span>
              </template>
            </Column>
            <Column header="Actions">
              <template #body="{ data }">
                <div class="flex flex-wrap gap-1">
                  <Button
                    label="Edit"
                    size="small"
                    text
                    @click="openEditDataset(data)"
                  />
                  <Button
                    label="Delete"
                    size="small"
                    severity="danger"
                    text
                    @click="removeDataset(data)"
                  />
                </div>
              </template>
            </Column>
          </DataTable>
          <p v-else-if="!loading" class="m-0 mb-4 text-sm text-muted-color">
            No dataset competences registered yet.
          </p>

          <template v-if="unregisteredDatasets.length">
            <h3 class="mb-2 text-sm font-medium text-color">Unregistered (Companion)</h3>
            <p class="m-0 mb-2 text-xs text-muted-color">
              These datasets exist in Companion but have no competence for high-assurance retrieve.
            </p>
            <DataTable
              :value="unregisteredDatasets"
              size="small"
              striped-rows
              class="text-sm"
            >
              <Column field="name" header="Dataset" />
              <Column header="Status">
                <template #body>
                  <span class="text-xs text-amber-600 dark:text-amber-400">Unregistered</span>
                </template>
              </Column>
              <Column header="Actions">
                <template #body="{ data }">
                  <Button
                    label="Register competence"
                    size="small"
                    text
                    @click="openCreateDataset(data)"
                  />
                </template>
              </Column>
            </DataTable>
          </template>
        </template>

        <EcanLabProgramTemplatesPanel
          v-else-if="activeTab === 'templates'"
          embedded
          :external-catalog="catalog"
          :external-loading="loading"
          @saved="reloadCatalog"
        />
      </template>
    </Card>
    <EcanLabMcpCatalogDialog
      v-model:visible="mcpDialogVisible"
      :mode="mcpDialogMode"
      :initial="mcpDialogInitial"
      :preset-mcp-server-id="mcpCreatePresetId"
      :existing-competence-ids="allCompetenceIds"
      :cataloged-mcp-server-ids="catalogedMcpServerIds"
      @saved="reloadCatalog"
      @update:visible="(v) => { if (!v) mcpCreatePresetId = null; }"
    />
    <EcanLabDatasetCatalogDialog
      v-model:visible="datasetDialogVisible"
      :mode="datasetDialogMode"
      :initial="datasetDialogInitial"
      :preset-dataset-id="datasetCreatePresetId"
      :existing-competence-ids="allCompetenceIds"
      :cataloged-dataset-ids="catalogedDatasetIds"
      @saved="reloadCatalog"
      @update:visible="(v) => { if (!v) datasetCreatePresetId = null; }"
    />
  </EcanLabPageLayout>
</template>