<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { faArrowLeft } from "@fortawesome/free-solid-svg-icons";
import type { Dataset, IngestJob, Source } from "@big-brain/shared";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Message from "primevue/message";
import ProgressSpinner from "primevue/progressspinner";
import Tag from "primevue/tag";
import { fetchDataset } from "@/api/datasets";
import { fetchSources } from "@/api/sources";
import { fetchCompanion, patchCompanion } from "@/api/companion";
import { fetchDatasetJobs } from "@/api/ingest-jobs";
import { commitIngest } from "@/api/ingest";
import { dedupeSourcesByLabel, duplicateSourceCount } from "@/lib/dedupe-sources";

const route = useRoute();
const router = useRouter();

const datasetId = computed(() => route.params.id as string);
const dataset = ref<Dataset | null>(null);
const sources = ref<Source[]>([]);
const jobs = ref<IngestJob[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const attached = ref(false);
const attachBusy = ref(false);
const retrySourceId = ref<string | null>(null);
let pollTimer: ReturnType<typeof setInterval> | null = null;

const hasActiveJobs = computed(() =>
  jobs.value.some((j) => j.state === "queued" || j.state === "running"),
);

const displaySources = computed(() => dedupeSourcesByLabel(sources.value));
const duplicateSourceHidden = computed(() => duplicateSourceCount(sources.value));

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

function jobSeverity(state: IngestJob["state"]) {
  switch (state) {
    case "done":
      return "success";
    case "running":
    case "queued":
      return "info";
    case "failed":
      return "danger";
    default:
      return "secondary";
  }
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

async function loadJobs() {
  jobs.value = await fetchDatasetJobs(datasetId.value);
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    dataset.value = await fetchDataset(datasetId.value);
    sources.value = await fetchSources(datasetId.value);
    const companion = await fetchCompanion();
    attached.value = companion.datasetIds.includes(datasetId.value);
    await loadJobs();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Failed to load dataset";
    dataset.value = null;
  } finally {
    loading.value = false;
  }
}

async function attachToCompanion() {
  attachBusy.value = true;
  try {
    await patchCompanion({ addDatasetIds: [datasetId.value] });
    attached.value = true;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Attach failed";
  } finally {
    attachBusy.value = false;
  }
}

async function retryIngest(sourceId: string) {
  retrySourceId.value = sourceId;
  error.value = null;
  try {
    await commitIngest(sourceId);
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Retry failed";
    await loadJobs();
  } finally {
    retrySourceId.value = null;
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => {
    void loadJobs().then(() => {
      if (!hasActiveJobs.value) {
        void load();
        stopPolling();
      }
    });
  }, 2000);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

watch(hasActiveJobs, (active) => {
  if (active) startPolling();
  else stopPolling();
});

onMounted(() => {
  void load().then(() => {
    if (hasActiveJobs.value) startPolling();
  });
});

onUnmounted(() => stopPolling());

watch(datasetId, () => {
  void load();
});
</script>

<template>
  <div class="max-w-2xl space-y-4">
    <Button
      label="All datasets"
      severity="secondary"
      text
      class="!px-0"
      @click="router.push({ name: 'datasets' })"
    >
      <template #icon>
        <FaIcon :icon="faArrowLeft" />
      </template>
    </Button>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

    <div
      v-if="loading"
      class="flex justify-center py-16"
      aria-busy="true"
      aria-label="Loading dataset"
    >
      <ProgressSpinner />
    </div>

    <template v-else-if="dataset">
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="m-0 text-xl font-semibold text-color">{{ dataset.name }}</h1>
        <Tag :value="dataset.status" :severity="statusSeverity(dataset.status)" />
      </div>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Overview</template>
        <template #content>
          <dl class="m-0 space-y-2 text-sm">
            <div class="flex gap-2">
              <dt class="w-36 shrink-0 text-muted-color">Chunks</dt>
              <dd class="m-0 text-color">{{ dataset.chunkCount }}</dd>
            </div>
            <div class="flex gap-2">
              <dt class="w-36 shrink-0 text-muted-color">Chroma collection</dt>
              <dd class="m-0 font-mono text-xs text-color">
                {{ dataset.vectorCollectionName }}
              </dd>
            </div>
          </dl>
          <Button
            v-if="dataset.status === 'ready' && dataset.chunkCount > 0"
            :label="attached ? 'Attached to agent' : 'Attach to agent'"
            class="mt-4"
            :disabled="attached"
            :loading="attachBusy"
            @click="attachToCompanion"
          />
        </template>
      </Card>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Ingest jobs</template>
        <template #content>
          <DataTable
            v-if="jobs.length"
            :value="jobs"
            size="small"
            class="text-sm"
          >
            <Column header="When" style="width: 11rem">
              <template #body="{ data }">
                <span class="text-muted-color">{{ formatTime(data.createdAt) }}</span>
              </template>
            </Column>
            <Column field="sourceLabel" header="Source" />
            <Column header="State" style="width: 7rem">
              <template #body="{ data }">
                <Tag :value="data.state" :severity="jobSeverity(data.state)" />
              </template>
            </Column>
            <Column header="Chunks" style="width: 5rem">
              <template #body="{ data }">
                {{ data.statsChunks ?? "—" }}
              </template>
            </Column>
            <Column header="Error">
              <template #body="{ data }">
                <span
                  v-if="data.errorMessage"
                  class="text-xs text-red-500 dark:text-red-400"
                >
                  {{ data.errorMessage }}
                </span>
                <span v-else class="text-muted-color">—</span>
              </template>
            </Column>
            <Column header="" style="width: 6rem">
              <template #body="{ data }">
                <Button
                  v-if="data.state === 'failed'"
                  label="Retry"
                  text
                  size="small"
                  :loading="retrySourceId === data.sourceId"
                  @click="retryIngest(data.sourceId)"
                />
              </template>
            </Column>
          </DataTable>
          <p v-else class="m-0 text-sm text-muted-color">
            No ingest jobs yet — approve ingest in Grow brain.
          </p>
        </template>
      </Card>

      <Card
        class="border border-dashed border-surface shadow-none dark:border-surface-600"
      >
        <template #title>Sources</template>
        <template #content>
          <Message
            v-if="duplicateSourceHidden > 0"
            severity="warn"
            :closable="false"
            class="mb-3"
          >
            {{ duplicateSourceHidden }} duplicate upload(s) hidden — same filename indexed once
            and pending once. Run
            <code class="text-xs">npm run dedupe:sources</code>
            to clean up.
          </Message>
          <ul
            v-if="displaySources.length"
            class="m-0 mb-3 list-none space-y-2 p-0 text-sm"
          >
            <li
              v-for="src in displaySources"
              :key="src.id"
              class="flex flex-wrap items-center justify-between gap-2"
            >
              <span class="truncate text-color">{{ src.label }}</span>
              <span class="flex shrink-0 items-center gap-2 text-muted-color">
                {{ src.kind }} · {{ src.extractStatus }}
                <Tag
                  v-if="src.ingestState === 'done'"
                  severity="success"
                  value="Indexed"
                  class="text-xs"
                />
                <Button
                  v-if="src.ingestState === 'done'"
                  label="Re-ingest"
                  text
                  size="small"
                  @click="
                    router.push({
                      name: 'grow-ingest',
                      query: { dataset: dataset.id, source: src.id },
                    })
                  "
                />
                <Button
                  v-else-if="src.extractStatus === 'ready'"
                  label="Ingest"
                  text
                  size="small"
                  @click="
                    router.push({
                      name: 'grow-ingest',
                      query: { dataset: dataset.id, source: src.id },
                    })
                  "
                />
              </span>
            </li>
          </ul>
          <p v-else class="m-0 text-sm text-muted-color">No sources yet.</p>
          <Button
            label="Add source (Acquire)"
            class="mt-3"
            @click="
              router.push({
                name: 'grow-acquire',
                query: { dataset: dataset.id },
              })
            "
          />
        </template>
      </Card>
    </template>
  </div>
</template>