<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  suggestDatasetCompetenceId,
  type DatasetCatalogUpsertBody,
} from "@big-brain/shared";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import Button from "primevue/button";
import { fetchDatasets } from "@/api/datasets";
import { upsertDatasetCatalogRow } from "@/api/ecan";
import type { Dataset } from "@big-brain/shared";

export type DatasetCatalogDialogInitial = DatasetCatalogUpsertBody & {
  competenceId: string;
};

const props = defineProps<{
  mode: "create" | "edit";
  initial?: DatasetCatalogDialogInitial | null;
  existingCompetenceIds?: string[];
  catalogedDatasetIds?: string[];
  presetDatasetId?: string | null;
}>();

const visible = defineModel<boolean>("visible", { required: true });

const emit = defineEmits<{ saved: [] }>();

const saving = ref(false);
const error = ref<string | null>(null);
const loadingRows = ref(false);
const datasets = ref<Dataset[]>([]);

const editCompetenceId = ref("");
const name = ref("");
const datasetId = ref<string | null>(null);
const linkedDatasetLabel = ref("");

const datasetOptions = computed(() => {
  const used = new Set(props.catalogedDatasetIds ?? []);
  return datasets.value
    .filter((d) => props.mode === "edit" || !used.has(d.id))
    .map((d) => ({ label: d.name, value: d.id }));
});

const previewId = computed(() => {
  if (props.mode === "edit") return editCompetenceId.value;
  if (!name.value.trim()) return "—";
  return suggestDatasetCompetenceId(
    name.value,
    props.existingCompetenceIds ?? [],
  );
});

watch(visible, async (open) => {
  if (!open) return;
  error.value = null;
  loadingRows.value = true;
  try {
    datasets.value = await fetchDatasets();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load datasets";
  } finally {
    loadingRows.value = false;
  }
  const i = props.initial;
  if (i) {
    editCompetenceId.value = i.competenceId;
    name.value = i.name;
    datasetId.value = i.datasetId;
    const row = datasets.value.find((d) => d.id === i.datasetId);
    linkedDatasetLabel.value = row?.name ?? "Linked dataset";
  } else {
    editCompetenceId.value = "";
    name.value = "";
    datasetId.value = null;
    linkedDatasetLabel.value = "";
    if (props.presetDatasetId) {
      datasetId.value = props.presetDatasetId;
      const row = datasets.value.find((d) => d.id === props.presetDatasetId);
      if (row) name.value = row.name;
    }
  }
});

watch(datasetId, (id) => {
  if (props.mode !== "create" || !id) return;
  const row = datasets.value.find((d) => d.id === id);
  if (row && !name.value.trim()) name.value = row.name;
});

async function save() {
  if (!name.value.trim()) {
    error.value = "Enter a catalog display name.";
    return;
  }
  if (props.mode === "create" && !datasetId.value) {
    error.value = "Select a dataset from Companion.";
    return;
  }
  saving.value = true;
  error.value = null;
  try {
    const body: DatasetCatalogUpsertBody = {
      name: name.value.trim(),
      datasetId: datasetId.value ?? props.initial!.datasetId,
    };
    await upsertDatasetCatalogRow(
      body,
      props.mode === "edit",
      editCompetenceId.value || undefined,
    );
    emit("saved");
    visible.value = false;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Save failed";
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    class="w-full max-w-lg"
    :header="mode === 'create' ? 'Add dataset competence' : 'Edit dataset competence'"
  >
    <p v-if="error" class="mb-2 text-sm text-red-600">{{ error }}</p>
    <p v-if="loadingRows" class="m-0 text-sm text-muted-color">Loading datasets…</p>
    <form v-else class="flex flex-col gap-3" @submit.prevent="save">
      <div v-if="mode === 'create'">
        <label class="text-sm">
          <span class="text-muted-color">Dataset (Companion)</span>
          <Select
            v-model="datasetId"
            :options="datasetOptions"
            option-label="label"
            option-value="value"
            class="mt-1 w-full"
            filter
            placeholder="Select dataset"
          />
        </label>
        <p v-if="datasetOptions.length === 0" class="mt-1 text-xs text-muted-color">
          Create datasets under <strong>Datasets</strong> first, or all already have competences.
        </p>
      </div>
      <p v-else class="m-0 text-sm text-muted-color">
        Linked dataset: <strong>{{ linkedDatasetLabel }}</strong>
      </p>
      <label class="text-sm">
        <span class="text-muted-color">Competence label</span>
        <InputText v-model="name" class="mt-1 w-full" />
      </label>
      <p class="m-0 text-xs text-muted-color">
        Signed reference (automatic):
        <span class="font-mono text-color">{{ previewId }}</span>
      </p>
      <div class="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          label="Cancel"
          severity="secondary"
          text
          @click="visible = false"
        />
        <Button type="submit" label="Save competence" :loading="saving" />
      </div>
    </form>
  </Dialog>
</template>