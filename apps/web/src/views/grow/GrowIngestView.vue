<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import InputNumber from "primevue/inputnumber";
import Message from "primevue/message";
import ProgressSpinner from "primevue/progressspinner";
import Select from "primevue/select";
import Tag from "primevue/tag";
import GrowPillarNav from "@/components/GrowPillarNav.vue";
import { fetchDataset, fetchDatasets } from "@/api/datasets";
import type { Dataset } from "@big-brain/shared";
import { commitIngest, previewIngest, suggestParse } from "@/api/ingest";
import { patchCompanion } from "@/api/companion";
import { fetchSources } from "@/api/sources";
import { useGrowContext } from "@/composables/useGrowContext";
import type { IngestChunking, IngestChunkPreview, Source } from "@big-brain/shared";
import { dedupeSourcesByLabel, duplicateSourceCount } from "@/lib/dedupe-sources";

type SourceReview = {
  chunking: IngestChunking;
  previewChunks: IngestChunkPreview[];
  previewTotal: number;
  suggestRationale: string | null;
  suggestWarnings: string[];
  previewed: boolean;
  approved: boolean;
};

const defaultChunking = (): IngestChunking => ({
  strategy: "paragraph",
  maxChars: 1200,
  overlapChars: 150,
});

function emptyReview(): SourceReview {
  return {
    chunking: defaultChunking(),
    previewChunks: [],
    previewTotal: 0,
    suggestRationale: null,
    suggestWarnings: [],
    previewed: false,
    approved: false,
  };
}

const router = useRouter();
const route = useRoute();
const {
  selectedDatasetId,
  loadGrowContext,
  reconcileGrowDatasetId,
  setGrowDatasetId,
} = useGrowContext();

const datasets = ref<Dataset[]>([]);
const datasetName = ref<string | null>(null);
const chunkCountOnDataset = ref(0);
const loading = ref(true);
const datasetSwitching = ref(false);
const sources = ref<Source[]>([]);
const selectedSourceId = ref<string | null>(null);
const reviewBySourceId = reactive<Record<string, SourceReview>>({});

const chunking = ref<IngestChunking>(defaultChunking());
const previewChunks = ref<IngestChunkPreview[]>([]);
const previewTotal = ref(0);
const suggestRationale = ref<string | null>(null);
const suggestWarnings = ref<string[]>([]);

const previewLoading = ref(false);
const suggestLoading = ref(false);
const approveLoading = ref(false);
const bulkDefaultsLoading = ref(false);
const ingestAllLoading = ref(false);
const error = ref<string | null>(null);
const success = ref<string | null>(null);
const attachLoading = ref(false);
const attachedToCompanion = ref(false);

const strategyOptions = [
  { label: "Paragraph (fixed size)", value: "paragraph" },
  { label: "Fixed", value: "fixed" },
  { label: "Semantic (same as fixed v1)", value: "semantic" },
];

const acquireDone = computed(() => datasets.value.length > 0);

const datasetOptions = computed(() =>
  datasets.value.map((d) => ({
    label: d.name,
    value: d.id,
    status: d.status,
    chunkCount: d.chunkCount,
  })),
);

const duplicateSourceHidden = computed(() => duplicateSourceCount(sources.value));

const readySources = computed(() =>
  dedupeSourcesByLabel(
    sources.value.filter((s) => s.extractStatus === "ready"),
  ),
);

const indexedSources = computed(() =>
  readySources.value.filter((s) => s.ingestState === "done"),
);

const pendingSources = computed(() =>
  readySources.value.filter((s) => s.ingestState !== "done"),
);

const ingestDone = computed(
  () =>
    readySources.value.length > 0 &&
    pendingSources.value.length === 0,
);

const approvedCount = computed(
  () =>
    pendingSources.value.filter((s) => reviewBySourceId[s.id]?.approved).length,
);

const allPendingApproved = computed(
  () =>
    pendingSources.value.length > 0 &&
    approvedCount.value === pendingSources.value.length,
);

const reingestApprovedCount = computed(
  () =>
    indexedSources.value.filter((s) => reviewBySourceId[s.id]?.approved).length,
);

const allIndexedApprovedForReingest = computed(
  () =>
    indexedSources.value.length > 0 &&
    reingestApprovedCount.value === indexedSources.value.length,
);

const selectedSource = computed(() =>
  readySources.value.find((s) => s.id === selectedSourceId.value),
);

const reingestSelected = computed(
  () => selectedSource.value?.ingestState === "done",
);

const showIngestEditor = computed(
  () =>
    Boolean(selectedSource.value) &&
    (pendingSources.value.some((s) => s.id === selectedSource.value!.id) ||
      reingestSelected.value),
);

function ensureReview(sourceId: string): SourceReview {
  if (!reviewBySourceId[sourceId]) {
    reviewBySourceId[sourceId] = emptyReview();
  }
  return reviewBySourceId[sourceId];
}

function persistEditorToReview(sourceId: string) {
  const r = ensureReview(sourceId);
  r.chunking = { ...chunking.value };
  r.previewChunks = [...previewChunks.value];
  r.previewTotal = previewTotal.value;
  r.suggestRationale = suggestRationale.value;
  r.suggestWarnings = [...suggestWarnings.value];
  if (previewTotal.value > 0) r.previewed = true;
}

function loadEditorFromReview(sourceId: string) {
  const r = ensureReview(sourceId);
  chunking.value = { ...r.chunking };
  previewChunks.value = [...r.previewChunks];
  previewTotal.value = r.previewTotal;
  suggestRationale.value = r.suggestRationale;
  suggestWarnings.value = [...r.suggestWarnings];
}

function sourceKindLabel(kind: Source["kind"]): string {
  if (kind === "url") return "URL";
  if (kind === "api") return "API";
  if (kind === "sqlite") return "SQLite";
  return "File";
}

function sourceStatusLabel(src: Source): { label: string; severity: "success" | "info" | "warn" | "secondary" } {
  const r = reviewBySourceId[src.id];
  if (src.ingestState === "done") {
    if (r?.approved) return { label: "Approved", severity: "info" };
    if (r?.previewed) return { label: "Previewed", severity: "warn" };
    return { label: "Indexed", severity: "success" };
  }
  if (r?.approved) return { label: "Approved", severity: "info" };
  if (r?.previewed) return { label: "Previewed", severity: "warn" };
  return { label: "Needs review", severity: "secondary" };
}

function pickFirstPendingReview() {
  const next =
    pendingSources.value.find((s) => !reviewBySourceId[s.id]?.approved) ??
    pendingSources.value[0];
  if (next) selectedSourceId.value = next.id;
}

async function loadDatasetContext() {
  if (!selectedDatasetId.value) return;
  const ds = await fetchDataset(selectedDatasetId.value);
  datasetName.value = ds.name;
  chunkCountOnDataset.value = ds.chunkCount;
}

async function loadSources() {
  if (!selectedDatasetId.value) return;
  sources.value = await fetchSources(selectedDatasetId.value);
  for (const s of readySources.value) {
    ensureReview(s.id);
  }
  if (
    selectedSourceId.value &&
    !readySources.value.some((s) => s.id === selectedSourceId.value)
  ) {
    selectedSourceId.value = null;
  }
  if (!selectedSourceId.value) {
    pickFirstPendingReview();
  }
}

function clearReviewState() {
  for (const key of Object.keys(reviewBySourceId)) {
    delete reviewBySourceId[key];
  }
  selectedSourceId.value = null;
  chunking.value = defaultChunking();
  previewChunks.value = [];
  previewTotal.value = 0;
  suggestRationale.value = null;
  suggestWarnings.value = [];
  success.value = null;
  attachedToCompanion.value = false;
}

async function refreshDatasetList() {
  datasets.value = await fetchDatasets();
}

async function changeIngestDataset(id: string | null) {
  if (!id || id === selectedDatasetId.value) return;
  datasetSwitching.value = true;
  error.value = null;
  setGrowDatasetId(id);
  clearReviewState();
  try {
    await Promise.all([loadDatasetContext(), loadSources()]);
    if (selectedSourceId.value) {
      loadEditorFromReview(selectedSourceId.value);
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Failed to load dataset";
  } finally {
    datasetSwitching.value = false;
  }
}

async function runSuggest() {
  if (!selectedSourceId.value) return;
  suggestLoading.value = true;
  error.value = null;
  try {
    const s = await suggestParse(selectedSourceId.value);
    chunking.value = { ...s.chunking };
    suggestRationale.value = `${s.rationale} (${s.source === "model" ? "model" : "heuristic"})`;
    suggestWarnings.value = s.warnings;
    const r = ensureReview(selectedSourceId.value);
    r.approved = false;
    r.previewed = false;
    r.previewTotal = 0;
    r.previewChunks = [];
    previewChunks.value = [];
    previewTotal.value = 0;
    persistEditorToReview(selectedSourceId.value);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Suggest failed";
  } finally {
    suggestLoading.value = false;
  }
}

async function runPreview() {
  if (!selectedSourceId.value) return;
  previewLoading.value = true;
  error.value = null;
  try {
    const body = await previewIngest(selectedSourceId.value, chunking.value);
    chunking.value = body.chunking;
    previewChunks.value = body.chunks;
    previewTotal.value = body.chunkCount;
    const r = ensureReview(selectedSourceId.value);
    r.approved = false;
    persistEditorToReview(selectedSourceId.value);
  } catch (e) {
    previewChunks.value = [];
    previewTotal.value = 0;
    error.value = e instanceof Error ? e.message : "Preview failed";
  } finally {
    previewLoading.value = false;
  }
}

function approveCurrentSource() {
  if (!selectedSourceId.value) return;
  if (previewTotal.value <= 0) {
    error.value = "Preview chunks for this source before approving.";
    return;
  }
  error.value = null;
  approveLoading.value = true;
  try {
    persistEditorToReview(selectedSourceId.value);
    const r = ensureReview(selectedSourceId.value);
    r.approved = true;
    success.value = `Approved “${selectedSource.value?.label ?? "source"}”.`;
    if (!reingestSelected.value) {
      const next = pendingSources.value.find(
        (s) => s.id !== selectedSourceId.value && !reviewBySourceId[s.id]?.approved,
      );
      if (next) selectedSourceId.value = next.id;
    }
  } finally {
    approveLoading.value = false;
  }
}

function unapproveSource(sourceId: string) {
  const r = ensureReview(sourceId);
  r.approved = false;
  success.value = null;
}

function sourceHasPendingSettings(sourceId: string): boolean {
  const r = reviewBySourceId[sourceId];
  if (!r) return false;
  if (r.approved || r.previewed) return true;
  if (r.suggestRationale || r.suggestWarnings.length > 0) return true;
  const d = defaultChunking();
  return (
    r.chunking.strategy !== d.strategy ||
    r.chunking.maxChars !== d.maxChars ||
    r.chunking.overlapChars !== d.overlapChars
  );
}

function resetSourceReview(sourceId: string) {
  reviewBySourceId[sourceId] = emptyReview();
  if (selectedSourceId.value === sourceId) {
    loadEditorFromReview(sourceId);
  }
  success.value = null;
}

async function runReingestCurrent() {
  if (!selectedSourceId.value || !reingestSelected.value) return;
  const r = reviewBySourceId[selectedSourceId.value];
  if (!r?.approved || previewTotal.value <= 0) {
    error.value = "Preview chunks and approve this source before re-ingesting.";
    return;
  }
  ingestAllLoading.value = true;
  error.value = null;
  success.value = null;
  try {
    const result = await commitIngest(selectedSourceId.value, r.chunking);
    success.value = `Re-ingested “${selectedSource.value?.label ?? "source"}” — ${result.chunkCount} chunks (source vectors replaced).`;
    await loadSources();
    await loadDatasetContext();
    resetSourceReview(selectedSourceId.value);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Re-ingest failed";
    await loadSources();
    await loadDatasetContext();
  } finally {
    ingestAllLoading.value = false;
  }
}

const DEFAULT_CHUNKING_LABEL =
  "paragraph strategy, 1200 max chars, 150 overlap";

type BulkApproveTarget = "pending" | "indexed";

async function approveAllWithDefaults(
  target: BulkApproveTarget,
  thenCommit: boolean,
) {
  const allOnTarget =
    target === "pending" ? pendingSources.value : indexedSources.value;
  const unapproved = allOnTarget.filter((s) => !reviewBySourceId[s.id]?.approved);
  if (unapproved.length === 0) return;
  if (thenCommit) {
    const verb = target === "pending" ? "ingest into Chroma" : "re-ingest (replace vectors)";
    const ok = window.confirm(
      `Preview and approve ${unapproved.length} source(s) with default chunking (${DEFAULT_CHUNKING_LABEL}), then ${verb}? You can still inspect each source afterward in chat.`,
    );
    if (!ok) return;
  }
  if (selectedSourceId.value) {
    persistEditorToReview(selectedSourceId.value);
  }
  bulkDefaultsLoading.value = true;
  error.value = null;
  success.value = null;
  const failures: string[] = [];
  const approvedOnTarget = () =>
    allOnTarget.filter((s) => reviewBySourceId[s.id]?.approved).length;
  try {
    for (const src of unapproved) {
      const r = ensureReview(src.id);
      r.chunking = defaultChunking();
      r.suggestRationale = null;
      r.suggestWarnings = [];
      try {
        const body = await previewIngest(src.id, r.chunking);
        r.chunking = { ...body.chunking };
        r.previewChunks = body.chunks;
        r.previewTotal = body.chunkCount;
        r.previewed = body.chunkCount > 0;
        if (body.chunkCount > 0) {
          r.approved = true;
        } else {
          failures.push(`${src.label}: no chunks from preview`);
        }
      } catch (e) {
        failures.push(
          `${src.label}: ${e instanceof Error ? e.message : "preview failed"}`,
        );
      }
    }
    if (failures.length > 0) {
      error.value = failures.join("; ");
    }
    const noun = target === "pending" ? "ingest" : "re-ingest";
    success.value = `Approved ${approvedOnTarget()} of ${allOnTarget.length} source(s) with default settings for ${noun}.`;
    if (selectedSourceId.value) {
      loadEditorFromReview(selectedSourceId.value);
    }
    if (thenCommit) {
      if (target === "pending" && allPendingApproved.value) {
        await runIngestAll();
      } else if (target === "indexed" && allIndexedApprovedForReingest.value) {
        await runReingestAll();
      } else {
        const skip =
          target === "pending"
            ? "Ingest skipped — fix failed sources or approve them manually."
            : "Re-ingest skipped — fix failed sources or approve them manually.";
        error.value = [error.value, skip].filter(Boolean).join(" ");
      }
    }
  } finally {
    bulkDefaultsLoading.value = false;
  }
}

async function runReingestAll() {
  if (!allIndexedApprovedForReingest.value) return;
  ingestAllLoading.value = true;
  error.value = null;
  success.value = null;
  const toReingest = indexedSources.value.filter((s) => reviewBySourceId[s.id]?.approved);
  let totalChunks = 0;
  try {
    for (const src of toReingest) {
      const r = reviewBySourceId[src.id]!;
      const result = await commitIngest(src.id, r.chunking);
      totalChunks += result.chunkCount;
      chunkCountOnDataset.value = result.dataset.chunkCount;
      resetSourceReview(src.id);
    }
    await loadSources();
    await loadDatasetContext();
    success.value =
      `Re-ingested ${toReingest.length} source(s) (${totalChunks} chunks this run). ` +
      `Dataset total: ${chunkCountOnDataset.value} chunks indexed.`;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Re-ingest failed";
    await loadSources();
    await loadDatasetContext();
  } finally {
    ingestAllLoading.value = false;
  }
}

async function runIngestAll() {
  if (!allPendingApproved.value) return;
  ingestAllLoading.value = true;
  error.value = null;
  success.value = null;
  attachedToCompanion.value = false;
  const toIngest = pendingSources.value.filter((s) => reviewBySourceId[s.id]?.approved);
  let totalChunks = 0;
  try {
    for (const src of toIngest) {
      const r = reviewBySourceId[src.id]!;
      const result = await commitIngest(src.id, r.chunking);
      totalChunks += result.chunkCount;
      chunkCountOnDataset.value = result.dataset.chunkCount;
    }
    await loadSources();
    await loadDatasetContext();
    success.value =
      `Ingested ${toIngest.length} source(s) (${totalChunks} chunks this run). ` +
      `Dataset total: ${chunkCountOnDataset.value} chunks indexed.`;
    if (selectedDatasetId.value) {
      await attachDataset(selectedDatasetId.value);
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Ingest failed";
    await loadSources();
    await loadDatasetContext();
  } finally {
    ingestAllLoading.value = false;
  }
}

async function attachDataset(datasetId: string) {
  attachLoading.value = true;
  try {
    await patchCompanion({ addDatasetIds: [datasetId] });
    attachedToCompanion.value = true;
  } catch (e) {
    error.value =
      (e instanceof Error ? e.message : "Attach failed") +
      " — ingest succeeded; attach from Datasets or retry.";
  } finally {
    attachLoading.value = false;
  }
}

function selectSource(id: string) {
  if (selectedSourceId.value && selectedSourceId.value !== id) {
    persistEditorToReview(selectedSourceId.value);
  }
  selectedSourceId.value = id;
}

watch(selectedSourceId, (id, prev) => {
  if (prev) persistEditorToReview(prev);
  if (!id) return;
  loadEditorFromReview(id);
  error.value = null;
});

onMounted(async () => {
  loadGrowContext();
  const qSource = route.query.source;
  if (typeof qSource === "string" && qSource) {
    selectedSourceId.value = qSource;
  }
  loading.value = true;
  try {
    await refreshDatasetList();
    reconcileGrowDatasetId(datasets.value.map((d) => d.id));
    const qDataset = route.query.dataset;
    if (typeof qDataset === "string" && datasets.value.some((d) => d.id === qDataset)) {
      setGrowDatasetId(qDataset);
    }
    if (!selectedDatasetId.value && datasets.value.length) {
      setGrowDatasetId(datasets.value[0]!.id);
    }
    if (selectedDatasetId.value) {
      await Promise.all([loadDatasetContext(), loadSources()]);
      if (selectedSourceId.value) {
        loadEditorFromReview(selectedSourceId.value);
      }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Failed to load ingest step";
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="max-w-3xl space-y-4">
    <GrowPillarNav
      :current="2"
      :acquire-done="acquireDone"
      :ingest-done="ingestDone"
    />

    <Message v-if="!acquireDone" severity="warn" :closable="false">
      Create a dataset in Acquire first.
      <Button
        label="Go to Acquire"
        class="ml-2"
        size="small"
        text
        @click="router.push('/grow/acquire')"
      />
    </Message>

    <div
      v-else-if="loading && !selectedDatasetId"
      class="flex justify-center py-12"
    >
      <ProgressSpinner />
    </div>

    <template v-else-if="acquireDone">
      <div class="space-y-3">
        <div>
          <h1 class="m-0 text-lg font-semibold text-color">Ingest into RAG</h1>
          <p class="m-0 mt-1 text-sm text-muted-color">
            Choose which dataset to index, then review and approve each source.
          </p>
        </div>

        <Card class="shadow-none dark:border dark:border-surface-700">
          <template #title>Dataset</template>
          <template #content>
            <label class="mb-1 block text-sm font-medium text-color" for="ingest-dataset">
              Ingest into
            </label>
            <Select
              input-id="ingest-dataset"
              :model-value="selectedDatasetId"
              :options="datasetOptions"
              option-label="label"
              option-value="value"
              class="w-full"
              placeholder="Choose a dataset"
              :loading="datasetSwitching"
              :disabled="ingestAllLoading"
              @update:model-value="changeIngestDataset"
            />
            <p
              v-if="selectedDatasetId && datasetName"
              class="m-0 mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-color"
            >
              <span>{{ datasetName }}</span>
              <Tag :value="`${chunkCountOnDataset} chunks indexed`" severity="secondary" />
            </p>
            <Button
              label="Add sources in Acquire"
              class="mt-3"
              severity="secondary"
              text
              size="small"
              @click="
                router.push({
                  path: '/grow/acquire',
                  query: selectedDatasetId ? { dataset: selectedDatasetId } : {},
                })
              "
            />
          </template>
        </Card>
      </div>

      <div v-if="loading || datasetSwitching" class="flex justify-center py-8">
        <ProgressSpinner />
      </div>

      <template v-if="selectedDatasetId && !loading && !datasetSwitching">
        <p v-if="pendingSources.length > 0" class="m-0 text-sm text-muted-color">
          Review each source: preview chunks, then approve. When all
          {{ pendingSources.length }} are approved, run ingest for the whole dataset.
        </p>

        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
        <Message v-if="success" severity="success" :closable="false">{{ success }}</Message>
        <Message
          v-if="duplicateSourceHidden > 0"
          severity="warn"
          :closable="false"
        >
          {{ duplicateSourceHidden }} duplicate upload(s) with the same filename are hidden in
          this list. Run
          <code class="text-xs">npm run dedupe:sources</code>
          to delete the extra copies (keeps the indexed one).
        </Message>

      <Card v-if="readySources.length === 0" class="border border-dashed border-surface shadow-none">
        <template #title>No ready sources</template>
        <template #content>
          <p class="m-0 text-sm text-muted-color">
            Add a file or URL in Acquire first. Only sources with a finished extract can be
            ingested.
          </p>
          <Button
            label="Back to Acquire"
            severity="secondary"
            class="mt-4"
            @click="router.push('/grow/acquire')"
          />
        </template>
      </Card>

      <template v-else>
        <Card class="shadow-none dark:border dark:border-surface-700">
          <template #title>Sources</template>
          <template #content>
            <ul class="m-0 list-none space-y-2 p-0">
              <li
                v-for="src in pendingSources"
                :key="src.id"
                class="flex flex-wrap items-center gap-2 rounded-border border border-surface px-3 py-2 dark:border-surface-600"
                :class="
                  selectedSourceId === src.id
                    ? 'ring-2 ring-primary bg-surface-50 dark:bg-surface-800'
                    : 'bg-surface-0 dark:bg-surface-900'
                "
              >
                <button
                  type="button"
                  class="min-w-0 flex-1 cursor-pointer truncate border-0 bg-transparent p-0 text-left text-sm font-medium text-color"
                  @click="selectSource(src.id)"
                >
                  {{ sourceKindLabel(src.kind) }} — {{ src.label }}
                </button>
                <Tag
                  :severity="sourceStatusLabel(src).severity"
                  :value="sourceStatusLabel(src).label"
                />
                <Button
                  v-if="sourceHasPendingSettings(src.id)"
                  label="Reset"
                  size="small"
                  severity="secondary"
                  text
                  aria-label="Reset parse settings for this source"
                  @click.stop="resetSourceReview(src.id)"
                />
                <Button
                  v-if="reviewBySourceId[src.id]?.approved"
                  label="Undo approve"
                  size="small"
                  severity="secondary"
                  text
                  @click.stop="unapproveSource(src.id)"
                />
              </li>
            </ul>
            <p
              v-if="pendingSources.length > 0"
              class="m-0 mb-0 mt-3 text-xs text-muted-color"
            >
              {{ approvedCount }} of {{ pendingSources.length }} approved for ingest
            </p>
            <div
              v-if="pendingSources.length > 0 && approvedCount < pendingSources.length"
              class="mt-3 flex flex-col gap-2 border-t border-surface pt-3 dark:border-surface-600"
            >
              <p class="m-0 text-xs text-muted-color">
                Bulk: preview each pending source with defaults ({{
                  DEFAULT_CHUNKING_LABEL
                }}) and mark approved — same API as Preview chunks, no model suggest.
              </p>
              <div class="flex flex-wrap gap-2">
                <Button
                  label="Approve all with defaults"
                  severity="secondary"
                  size="small"
                  :loading="bulkDefaultsLoading"
                  :disabled="ingestAllLoading || previewLoading || suggestLoading"
                  @click="approveAllWithDefaults('pending', false)"
                />
                <Button
                  :label="`Approve all & ingest (${pendingSources.length})`"
                  size="small"
                  :loading="bulkDefaultsLoading || ingestAllLoading"
                  :disabled="previewLoading || suggestLoading"
                  @click="approveAllWithDefaults('pending', true)"
                />
              </div>
            </div>
            <ul
              v-if="indexedSources.length > 0"
              class="m-0 mt-4 list-none space-y-2 border-t border-surface pt-3 p-0 text-sm dark:border-surface-600"
            >
              <li class="text-xs font-medium text-muted-color">
                Already indexed — select a source to re-ingest updated text
              </li>
              <li
                v-for="src in indexedSources"
                :key="src.id"
                class="flex flex-wrap items-center gap-2 rounded-border border border-surface px-3 py-2 dark:border-surface-600"
                :class="
                  selectedSourceId === src.id
                    ? 'ring-2 ring-primary bg-surface-50 dark:bg-surface-800'
                    : 'bg-surface-0 dark:bg-surface-900'
                "
              >
                <button
                  type="button"
                  class="min-w-0 flex-1 cursor-pointer truncate border-0 bg-transparent p-0 text-left text-sm text-color"
                  @click="selectSource(src.id)"
                >
                  {{ src.label }}
                </button>
                <Tag
                  :severity="sourceStatusLabel(src).severity"
                  :value="sourceStatusLabel(src).label"
                  class="text-xs"
                />
                <Button
                  v-if="sourceHasPendingSettings(src.id)"
                  label="Reset"
                  size="small"
                  severity="secondary"
                  text
                  aria-label="Reset parse settings for this source"
                  @click.stop="resetSourceReview(src.id)"
                />
                <Button
                  v-if="reviewBySourceId[src.id]?.approved"
                  label="Undo approve"
                  size="small"
                  severity="secondary"
                  text
                  @click.stop="unapproveSource(src.id)"
                />
                <Button
                  label="Re-ingest"
                  text
                  size="small"
                  @click.stop="selectSource(src.id)"
                />
              </li>
            </ul>
            <p
              v-if="indexedSources.length > 0"
              class="m-0 mb-0 mt-3 text-xs text-muted-color"
            >
              {{ reingestApprovedCount }} of {{ indexedSources.length }} approved for
              re-ingest
            </p>
            <div
              v-if="
                indexedSources.length > 0 &&
                reingestApprovedCount < indexedSources.length
              "
              class="mt-3 flex flex-col gap-2 border-t border-surface pt-3 dark:border-surface-600"
            >
              <p class="m-0 text-xs text-muted-color">
                Bulk re-ingest: preview each indexed source with defaults ({{
                  DEFAULT_CHUNKING_LABEL
                }}) and mark approved — same API as Preview chunks, no model suggest.
              </p>
              <div class="flex flex-wrap gap-2">
                <Button
                  label="Approve all with defaults"
                  severity="secondary"
                  size="small"
                  :loading="bulkDefaultsLoading"
                  :disabled="ingestAllLoading || previewLoading || suggestLoading"
                  @click="approveAllWithDefaults('indexed', false)"
                />
                <Button
                  :label="`Approve all & re-ingest (${indexedSources.length})`"
                  size="small"
                  :loading="bulkDefaultsLoading || ingestAllLoading"
                  :disabled="previewLoading || suggestLoading"
                  @click="approveAllWithDefaults('indexed', true)"
                />
              </div>
            </div>
          </template>
        </Card>

        <template v-if="showIngestEditor">
          <Card class="shadow-none dark:border dark:border-surface-700">
            <template #title>
              <div class="flex flex-col gap-0.5">
                <span>Parse assist</span>
                <span class="text-sm font-normal text-muted-color">
                  Reviewing:
                  <span class="text-color">{{ selectedSource.label }}</span>
                  <span class="text-muted-color"> · {{ sourceKindLabel(selectedSource.kind) }}</span>
                </span>
              </div>
            </template>
            <template #content>
              <p class="m-0 text-sm text-muted-color">
                Suggest chunk sizes (model when llm is up, else heuristics). Preview, then approve
                this source — ingest runs separately when every source is approved.
              </p>
              <div class="mt-3 flex flex-wrap gap-2">
                <Button
                  label="Suggest with model"
                  severity="secondary"
                  :loading="suggestLoading"
                  @click="runSuggest"
                />
                <Button
                  label="Preview chunks"
                  :loading="previewLoading"
                  @click="runPreview"
                />
                <Button
                  v-if="selectedSourceId && sourceHasPendingSettings(selectedSourceId)"
                  label="Reset settings"
                  severity="secondary"
                  text
                  @click="resetSourceReview(selectedSourceId)"
                />
              </div>
              <Message
                v-if="suggestRationale"
                severity="info"
                :closable="false"
                class="mt-3"
              >
                {{ suggestRationale }}
              </Message>
              <Message
                v-for="(w, i) in suggestWarnings"
                :key="i"
                severity="warn"
                :closable="false"
                class="mt-2"
              >
                {{ w }}
              </Message>
              <div class="mt-4 grid gap-3 sm:grid-cols-3">
                <div>
                  <label class="mb-1 block text-xs font-medium text-color">Strategy</label>
                  <Select
                    v-model="chunking.strategy"
                    :options="strategyOptions"
                    option-label="label"
                    option-value="value"
                    class="w-full"
                  />
                </div>
                <div>
                  <label class="mb-1 block text-xs font-medium text-color">Max chars</label>
                  <InputNumber v-model="chunking.maxChars" class="w-full" :min="200" :max="8000" />
                </div>
                <div>
                  <label class="mb-1 block text-xs font-medium text-color">Overlap</label>
                  <InputNumber
                    v-model="chunking.overlapChars"
                    class="w-full"
                    :min="0"
                    :max="2000"
                  />
                </div>
              </div>
            </template>
          </Card>

          <Card v-if="previewTotal > 0" class="shadow-none">
            <template #title>
              Chunk preview
              <span class="text-sm font-normal text-muted-color">
                (showing {{ previewChunks.length }} of {{ previewTotal }})
              </span>
            </template>
            <template #content>
              <DataTable :value="previewChunks" size="small" class="text-sm">
                <Column field="index" header="#" style="width: 3rem" />
                <Column field="charCount" header="Chars" style="width: 5rem" />
                <Column field="text" header="Text" />
              </DataTable>

              <div class="mt-3 flex flex-wrap gap-2">
                <Button
                  :label="
                    reviewBySourceId[selectedSourceId!]?.approved
                      ? 'Approved'
                      : 'Approve this source'
                  "
                  :severity="reviewBySourceId[selectedSourceId!]?.approved ? 'success' : undefined"
                  :loading="approveLoading"
                  :disabled="reviewBySourceId[selectedSourceId!]?.approved"
                  @click="approveCurrentSource"
                />
                <Button
                  v-if="reingestSelected && reviewBySourceId[selectedSourceId!]?.approved"
                  label="Re-ingest now"
                  :loading="ingestAllLoading"
                  @click="runReingestCurrent"
                />
              </div>
            </template>
          </Card>
        </template>

        <Card
          v-if="allIndexedApprovedForReingest && !showIngestEditor"
          class="border-primary/30 shadow-none dark:border-primary/40"
        >
          <template #title>Ready to re-ingest</template>
          <template #content>
            <p class="m-0 text-sm text-muted-color">
              All {{ indexedSources.length }} indexed sources are approved. Re-ingest replaces
              Chroma vectors for each source with fresh embeddings (e.g. after embed model
              changes).
            </p>
            <Button
              :label="`Re-ingest all ${indexedSources.length} sources`"
              class="mt-3"
              :loading="ingestAllLoading"
              @click="runReingestAll"
            />
          </template>
        </Card>

        <Card v-else-if="ingestDone" class="shadow-none border border-surface dark:border-surface-600">
          <template #title>Ingest complete</template>
          <template #content>
            <p class="m-0 text-sm text-muted-color">
              All sources on this dataset are indexed. To refresh vectors after guide or file
              changes, use bulk actions under <strong>Already indexed</strong> or pick a source
              and <strong>Re-ingest now</strong>.
            </p>
            <div class="mt-3 flex flex-wrap gap-2">
              <Button label="Open chat" @click="router.push('/chat')" />
              <Button
                label="Agent"
                severity="secondary"
                @click="router.push('/agent')"
              />
              <Button
                label="Add more sources"
                severity="secondary"
                @click="router.push('/grow/acquire')"
              />
            </div>
          </template>
        </Card>

        <Card
          v-if="allPendingApproved"
          class="border-primary/30 shadow-none dark:border-primary/40"
        >
          <template #title>Ready to ingest</template>
          <template #content>
            <p class="m-0 text-sm text-muted-color">
              All {{ pendingSources.length }} sources are approved. Ingest embeds chunks (vLLM
              <code>/embeddings</code> when available, else local MiniLM) and writes to Chroma.
            </p>
            <Button
              :label="`Ingest all ${pendingSources.length} sources`"
              class="mt-3"
              :loading="ingestAllLoading"
              @click="runIngestAll"
            />
            <Message
              v-if="attachedToCompanion"
              severity="success"
              :closable="false"
              class="mt-3"
            >
              Dataset attached to your agent — chat will use RAG on this knowledge set.
            </Message>
            <p v-else-if="attachLoading" class="mt-2 text-sm text-muted-color">
              Attaching to agent…
            </p>
          </template>
        </Card>

        <Card v-else-if="pendingSources.length > 0" class="shadow-none border border-dashed">
          <template #content>
            <p class="m-0 text-sm text-muted-color">
              Ingest unlocks when every source above is approved ({{
                approvedCount
              }}/{{ pendingSources.length }}).
            </p>
          </template>
        </Card>
      </template>
      </template>
    </template>
  </div>
</template>