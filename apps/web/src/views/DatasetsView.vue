<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { faPlus, faTrash } from "@fortawesome/free-solid-svg-icons";
import type { Dataset } from "@big-brain/shared";
import Button from "primevue/button";
import Card from "primevue/card";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressSpinner from "primevue/progressspinner";
import Tag from "primevue/tag";
import BbDeleteDatasetDialog from "@/components/BbDeleteDatasetDialog.vue";
import { createDataset, deleteDataset, fetchDatasets } from "@/api/datasets";
import { clearGrowDatasetIdIf } from "@/composables/useGrowContext";

const router = useRouter();
const datasets = ref<Dataset[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const showCreate = ref(false);
const newName = ref("");
const creating = ref(false);
const deleteTarget = ref<Dataset | null>(null);
const showDeleteDataset = ref(false);
const deleteDatasetBusy = ref(false);

function statusSeverity(status: Dataset["status"]) {
  switch (status) {
    case "ready":
      return "success";
    case "indexing":
      return "info";
    case "error":
      return "danger";
    default:
      return "secondary";
  }
}

async function refresh() {
  loading.value = true;
  error.value = null;
  try {
    datasets.value = await fetchDatasets();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Failed to load datasets";
  } finally {
    loading.value = false;
  }
}

async function onCreate() {
  const name = newName.value.trim();
  if (!name || creating.value) return;
  creating.value = true;
  error.value = null;
  try {
    const dataset = await createDataset({ name });
    showCreate.value = false;
    newName.value = "";
    await refresh();
    await router.push({ name: "dataset-detail", params: { id: dataset.id } });
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Create failed";
  } finally {
    creating.value = false;
  }
}

function openDeleteDataset(ds: Dataset, event: Event) {
  event.stopPropagation();
  deleteTarget.value = ds;
  showDeleteDataset.value = true;
}

async function onConfirmDeleteDataset() {
  if (!deleteTarget.value) return;
  deleteDatasetBusy.value = true;
  error.value = null;
  const deletedId = deleteTarget.value.id;
  try {
    await deleteDataset(deletedId, {
      confirmName: deleteTarget.value.name,
    });
    clearGrowDatasetIdIf(deletedId);
    showDeleteDataset.value = false;
    deleteTarget.value = null;
    await refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Delete failed";
  } finally {
    deleteDatasetBusy.value = false;
  }
}

onMounted(() => {
  void refresh();
});
</script>

<template>
  <div class="max-w-2xl space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 text-sm text-muted-color">
        Knowledge sets for RAG — attach sources in the next step.
      </p>
      <Button label="New dataset" @click="showCreate = true">
        <template #icon>
          <FaIcon :icon="faPlus" />
        </template>
      </Button>
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

    <div
      v-if="loading"
      class="flex justify-center py-16"
      aria-busy="true"
      aria-label="Loading datasets"
    >
      <ProgressSpinner />
    </div>

    <Card
      v-else-if="datasets.length === 0"
      class="border border-dashed border-surface shadow-none dark:border-surface-600"
    >
      <template #title>No datasets yet</template>
      <template #content>
        <p class="m-0 text-sm text-muted-color">
          Create a dataset, then add files or URLs from Grow brain.
        </p>
        <Button
          label="Create first dataset"
          class="mt-4"
          @click="showCreate = true"
        />
      </template>
    </Card>

    <ul v-else class="m-0 list-none space-y-2 p-0">
      <li v-for="ds in datasets" :key="ds.id">
        <Card
          class="cursor-pointer shadow-none transition-colors hover:bg-surface-50 dark:hover:bg-surface-800"
          @click="router.push({ name: 'dataset-detail', params: { id: ds.id } })"
        >
          <template #content>
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <p class="m-0 truncate font-medium text-color">{{ ds.name }}</p>
                <p class="m-0 mt-1 text-xs text-muted-color">
                  {{ ds.chunkCount }} chunks · {{ ds.vectorCollectionName }}
                </p>
              </div>
              <Tag :value="ds.status" :severity="statusSeverity(ds.status)" />
              <Button
                severity="danger"
                rounded
                text
                size="small"
                aria-label="Delete dataset"
                :disabled="deleteDatasetBusy"
                @click="openDeleteDataset(ds, $event)"
              >
                <template #icon>
                  <FaIcon :icon="faTrash" class="bb-menu-fa-icon" />
                </template>
              </Button>
            </div>
          </template>
        </Card>
      </li>
    </ul>

    <Dialog
      v-model:visible="showCreate"
      modal
      header="New dataset"
      class="w-full max-w-md"
      :closable="!creating"
      @hide="newName = ''"
    >
      <label class="mb-2 block text-sm font-medium text-color" for="ds-name">
        Name
      </label>
      <InputText
        id="ds-name"
        v-model="newName"
        class="w-full"
        placeholder="e.g. HR policies 2025"
        :disabled="creating"
        autofocus
        @keydown.enter.prevent="onCreate"
      />
      <template #footer>
        <Button
          label="Cancel"
          severity="secondary"
          text
          :disabled="creating"
          @click="showCreate = false"
        />
        <Button
          label="Create"
          :loading="creating"
          :disabled="!newName.trim()"
          @click="onCreate"
        />
      </template>
    </Dialog>

    <BbDeleteDatasetDialog
      v-model:visible="showDeleteDataset"
      :dataset="deleteTarget"
      :loading="deleteDatasetBusy"
      @confirm="onConfirmDeleteDataset"
    />
  </div>
</template>