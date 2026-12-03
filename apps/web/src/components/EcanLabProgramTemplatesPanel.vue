<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Message from "primevue/message";
import {
  deleteProgramTemplate,
  fetchCompetenceCatalog,
  type CompetenceCatalogResponse,
} from "@/api/ecan";
import type {
  CompetenceProgramTemplate,
  ProgramTemplateUpsertBody,
} from "@big-brain/shared";
import EcanLabProgramTemplateDialog from "@/components/EcanLabProgramTemplateDialog.vue";

const props = withDefaults(
  defineProps<{
    /** Render inside Catalog card (no nested Card, shared catalog fetch). */
    embedded?: boolean;
    externalCatalog?: CompetenceCatalogResponse | null;
    externalLoading?: boolean;
  }>(),
  {
    embedded: false,
    externalCatalog: null,
    externalLoading: false,
  },
);

const emit = defineEmits<{
  saved: [];
}>();

const loading = ref(true);
const error = ref<string | null>(null);
const internalCatalog = ref<CompetenceCatalogResponse | null>(null);

const catalog = computed(() =>
  props.embedded ? props.externalCatalog : internalCatalog.value,
);

const tableLoading = computed(() =>
  props.embedded ? props.externalLoading : loading.value,
);

const dialogVisible = ref(false);
const dialogMode = ref<"create" | "edit">("create");
const dialogInitial = ref<ProgramTemplateUpsertBody | null>(null);

async function reload() {
  if (props.embedded) {
    emit("saved");
    return;
  }
  loading.value = true;
  error.value = null;
  try {
    internalCatalog.value = await fetchCompetenceCatalog();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load templates";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  if (!props.embedded) void reload();
});

function openCreate() {
  dialogMode.value = "create";
  dialogInitial.value = null;
  dialogVisible.value = true;
}

function openEdit(row: CompetenceCatalogResponse["programTemplates"][number]) {
  dialogMode.value = "edit";
  dialogInitial.value = {
    competenceId: row.competenceId,
    name: row.name,
    template: row.template,
  };
  dialogVisible.value = true;
}

async function remove(row: CompetenceCatalogResponse["programTemplates"][number]) {
  if (!confirm(`Delete program template “${row.name}”?`)) return;
  try {
    await deleteProgramTemplate(row.competenceId);
    await reload();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Delete failed";
  }
}

defineExpose({ reload });

function toolsColumnLabel(tools: CompetenceProgramTemplate["tools"]): string {
  if (!tools.enabled) return "off";
  if (tools.allowedMcpServerIds?.length) {
    return `${tools.allowedMcpServerIds.length} MCP`;
  }
  if (tools.maxMcpServerCount > 0) {
    return `${tools.maxMcpServerCount} MCP (legacy cap)`;
  }
  return "on";
}
</script>

<template>
  <Message v-if="error" severity="error" class="mb-3 w-full">{{ error }}</Message>

  <Card
    v-if="catalog && !embedded"
    class="bb-card-titled shadow-none dark:border dark:border-surface-700"
  >
    <template #title>Program templates</template>
    <template #subtitle>
      Signed competence programs for high-assurance clamp and sub-agent child
      templates. Display name only — catalog reference is assigned automatically.
    </template>
    <template #content>
      <div class="mb-3">
        <Button label="Add program template" size="small" @click="openCreate" />
      </div>
      <DataTable
        v-if="catalog.programTemplates.length"
        :value="catalog.programTemplates"
        size="small"
        striped-rows
        class="text-sm"
        :loading="tableLoading"
      >
        <Column field="name" header="Template" />
        <Column header="Intent">
          <template #body="{ data }">
            {{ data.template.intent }}
          </template>
        </Column>
        <Column header="Retrieve">
          <template #body="{ data }">
            <span v-if="!data.template.retrieve.enabled">off</span>
            <span v-else>
              k≤{{ data.template.retrieve.maxK }},
              {{ data.template.retrieve.maxDatasetCount }} dataset(s)
            </span>
          </template>
        </Column>
        <Column header="Tools">
          <template #body="{ data }">
            {{ toolsColumnLabel(data.template.tools) }}
          </template>
        </Column>
        <Column header="Actions">
          <template #body="{ data }">
            <div class="flex flex-wrap gap-1">
              <Button label="Edit" size="small" text @click="openEdit(data)" />
              <Button
                label="Delete"
                size="small"
                severity="danger"
                text
                @click="remove(data)"
              />
            </div>
          </template>
        </Column>
      </DataTable>
      <p v-else-if="!tableLoading" class="m-0 text-sm text-muted-color">
        No program templates yet. Use <strong>Add program template</strong> to
        define retrieve/tools limits for HA and delegation.
      </p>
    </template>
  </Card>

  <template v-else-if="catalog && embedded">
    <p class="m-0 mb-3 text-sm text-muted-color">
      Signed competence programs for high-assurance clamp and sub-agent child
      templates. Display name only — catalog reference is assigned automatically.
    </p>
    <div class="mb-3">
      <Button label="Add program template" size="small" @click="openCreate" />
    </div>
    <DataTable
      v-if="catalog.programTemplates.length"
      :value="catalog.programTemplates"
      size="small"
      striped-rows
      class="text-sm"
      :loading="tableLoading"
    >
      <Column field="name" header="Template" />
      <Column header="Intent">
        <template #body="{ data }">
          {{ data.template.intent }}
        </template>
      </Column>
      <Column header="Retrieve">
        <template #body="{ data }">
          <span v-if="!data.template.retrieve.enabled">off</span>
          <span v-else>
            k≤{{ data.template.retrieve.maxK }},
            {{ data.template.retrieve.maxDatasetCount }} dataset(s)
          </span>
        </template>
      </Column>
      <Column header="Tools">
        <template #body="{ data }">
          {{ toolsColumnLabel(data.template.tools) }}
        </template>
      </Column>
      <Column header="Actions">
        <template #body="{ data }">
          <div class="flex flex-wrap gap-1">
            <Button label="Edit" size="small" text @click="openEdit(data)" />
            <Button
              label="Delete"
              size="small"
              severity="danger"
              text
              @click="remove(data)"
            />
          </div>
        </template>
      </Column>
    </DataTable>
    <p v-else-if="!tableLoading" class="m-0 text-sm text-muted-color">
      No program templates yet. Use <strong>Add program template</strong> to
      define retrieve/tools limits for HA and delegation.
    </p>
  </template>

  <p v-else-if="tableLoading" class="m-0 text-sm text-muted-color">Loading…</p>

  <EcanLabProgramTemplateDialog
    v-model:visible="dialogVisible"
    :mode="dialogMode"
    :initial="dialogInitial"
    :existing-template-ids="
      catalog?.programTemplates.map((t) => t.competenceId) ?? []
    "
    :catalog-mcp-servers="catalog?.mcpServers ?? []"
    @saved="reload"
  />
</template>