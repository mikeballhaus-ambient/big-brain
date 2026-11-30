<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  faChevronDown,
  faChevronRight,
  faPenToSquare,
  faPlus,
  faTable,
  faTrash,
  faUpload,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import type {
  Dataset,
  Source,
  SourceKind,
  ApiPreviewResponse,
  FeedPreviewResponse,
  GitPreviewResponse,
  UrlPreviewResponse,
} from "@big-brain/shared";
import Button from "primevue/button";
import Card from "primevue/card";
import Checkbox from "primevue/checkbox";
import Dialog from "primevue/dialog";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressSpinner from "primevue/progressspinner";
import RadioButton from "primevue/radiobutton";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Textarea from "primevue/textarea";
import GrowPillarNav from "@/components/GrowPillarNav.vue";
import BbDeleteDatasetDialog from "@/components/BbDeleteDatasetDialog.vue";
import { createDataset, deleteDataset, fetchDatasets } from "@/api/datasets";
import {
  addApiSource,
  addFileSource,
  addSqliteSource,
  addFeedSource,
  addGitSource,
  addUrlSource,
  previewApiSource,
  previewFeedSource,
  previewGitSource,
  deleteSource,
  buildSqliteIngestText,
  fetchSources,
  listSqliteTables,
  patchSourceLabel,
  patchSqliteTableSelection,
  previewUrlSource,
  processSqliteBatch,
} from "@/api/sources";
import {
  clearGrowDatasetId,
  clearGrowDatasetIdIf,
  reconcileGrowDatasetId,
  setGrowDatasetId,
  useGrowContext,
} from "@/composables/useGrowContext";

const route = useRoute();
const router = useRouter();
const { selectedDatasetId, loadGrowContext } = useGrowContext();

const datasets = ref<Dataset[]>([]);
const sources = ref<Source[]>([]);
const loading = ref(true);
const sourcesLoading = ref(false);
const error = ref<string | null>(null);
const pickId = ref<string | null>(null);
const showCreate = ref(false);
const newName = ref("");
const creating = ref(false);
const deleteTarget = ref<Dataset | null>(null);
const showDeleteDataset = ref(false);
const deleteDatasetBusy = ref(false);

const urlDraft = ref("");
const urlPreview = ref<UrlPreviewResponse | null>(null);
const urlRightsConfirmed = ref(false);
const urlBusy = ref(false);

const feedDraft = ref("");
const feedMaxEntries = ref(50);
const feedPreview = ref<FeedPreviewResponse | null>(null);
const feedRightsConfirmed = ref(false);
const feedBusy = ref(false);

const gitDraft = ref("");
const gitRefDraft = ref("main");
const gitPathPrefixDraft = ref("");
const gitMaxFiles = ref(200);
const gitPreview = ref<GitPreviewResponse | null>(null);
const gitRightsConfirmed = ref(false);
const gitBusy = ref(false);
type GitHeaderRow = { id: number; name: string; value: string };
let nextGitHeaderRowId = 1;
const gitHeaderRows = ref<GitHeaderRow[]>([]);

type ApiHeaderRow = { id: number; name: string; value: string };
let nextApiHeaderRowId = 1;

const apiDraft = ref("");
const apiHeaderRows = ref<ApiHeaderRow[]>([]);
const apiPreview = ref<ApiPreviewResponse | null>(null);
const apiRightsConfirmed = ref(false);
const apiBusy = ref(false);

const fileBusy = ref(false);
const sqliteBusy = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const sqliteInput = ref<HTMLInputElement | null>(null);
const pendingFiles = ref<File[]>([]);
const pendingSqliteFiles = ref<File[]>([]);
const removingSourceId = ref<string | null>(null);
const sqliteListTablesId = ref<string | null>(null);
const sqliteBuildIngestId = ref<string | null>(null);
const sqliteProcessBusy = ref(false);
const expandedSqliteIds = ref<Set<string>>(new Set());
const acquireTab = ref<"url" | "file" | "sqlite" | "api" | "feed" | "git">("file");
const showRenameSource = ref(false);
const renameTarget = ref<Source | null>(null);
const renameDraft = ref("");
const renameBusy = ref(false);

function sqliteTableCount(src: Source): number | null {
  if (src.kind !== "sqlite" || !src.schemaSnapshot) return null;
  const snap = src.schemaSnapshot as { tables?: unknown[] };
  return Array.isArray(snap.tables) ? snap.tables.length : null;
}

function pendingFileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function canRemoveSource(src: Source): boolean {
  if (src.kind === "sqlite" && src.sqliteStage === "processed") {
    return false;
  }
  return true;
}

const hasReadySource = computed(
  () => sources.value.some((s) => s.extractStatus === "ready"),
);
const acquireDone = computed(() => !!pickId.value && hasReadySource.value);

const SOURCE_KIND_ORDER: SourceKind[] = [
  "file",
  "sqlite",
  "url",
  "feed",
  "git",
  "api",
];

/** Tab labels — match 1.2 Source upload tabs */
const SOURCE_TAB_LABEL: Record<SourceKind, string> = {
  file: "Files",
  sqlite: "SQLite",
  url: "URL",
  feed: "RSS / Atom",
  git: "Git repo",
  api: "REST API",
};

const sourcesViewTab = ref<SourceKind>("file");

const sourcesByKind = computed(() => {
  const buckets = new Map<SourceKind, Source[]>();
  for (const kind of SOURCE_KIND_ORDER) buckets.set(kind, []);
  for (const src of sources.value) {
    buckets.get(src.kind)?.push(src);
  }
  return SOURCE_KIND_ORDER.filter((kind) => (buckets.get(kind)?.length ?? 0) > 0).map(
    (kind) => ({
      kind,
      label: SOURCE_TAB_LABEL[kind],
      items: buckets.get(kind)!,
    }),
  );
});

function sourceTabHasPending(group: {
  kind: SourceKind;
  items: Source[];
}): boolean {
  if (group.kind === "sqlite") {
    return group.items.some(
      (s) =>
        sqliteStage(s) === "pending" ||
        (s.extractStatus !== "ready" &&
          (sqliteStage(s) === "extracted" || sqliteStage(s) === "processed")),
    );
  }
  return group.items.some((s) => s.extractStatus === "pending");
}

watch(
  sourcesByKind,
  (groups) => {
    if (groups.length === 0) return;
    if (!groups.some((g) => g.kind === sourcesViewTab.value)) {
      sourcesViewTab.value = groups[0]!.kind;
    }
  },
  { immediate: true },
);

function sqliteStage(src: Source): string {
  return src.sqliteStage ?? "pending";
}

function sqliteTablesListed(src: Source): boolean {
  return sqliteStage(src) === "extracted" || sqliteStage(src) === "processed";
}

function sqliteTableNames(src: Source): string[] {
  if (src.kind !== "sqlite" || !src.schemaSnapshot) return [];
  const snap = src.schemaSnapshot as { tables?: { name: string }[] };
  return snap.tables?.map((t) => t.name) ?? [];
}

function sqliteSelectedSet(src: Source): Set<string> {
  return new Set(src.sqliteSelectedTables ?? []);
}

function isSqliteRowChecked(src: Source): boolean {
  return (src.sqliteSelectedTables?.length ?? 0) > 0;
}

const showProcessData = computed(() =>
  sources.value.some(
    (s) =>
      s.kind === "sqlite" &&
      sqliteStage(s) === "extracted" &&
      (s.sqliteSelectedTables?.length ?? 0) > 0,
  ),
);

function sourceStatusText(src: Source): string {
  if (src.kind === "sqlite") {
    const stage = sqliteStage(src);
    const n = src.sqliteSelectedTables?.length ?? 0;
    const total = sqliteTableCount(src) ?? 0;
    if (stage === "pending") return `${total} tables · list tables first`;
    if (src.extractStatus === "ready") return `${n} of ${total} tables · ingest text ready`;
    if (stage === "processed") return `${n} of ${total} tables · processed · build ingest text`;
    return `${n} of ${total} tables selected`;
  }
  if (src.extractStatus === "failed" && src.extractError) {
    return `failed · ${src.extractError}`;
  }
  const parts: string[] = [src.extractStatus];
  if (src.mime === "application/pdf" && src.extractStatus === "ready") {
    parts.unshift("PDF");
  }
  const tables = sqliteTableCount(src);
  if (tables !== null) parts.unshift(`${tables} tables`);
  if (src.ingestState && src.ingestState !== "none") parts.push(src.ingestState);
  return parts.join(" · ");
}

function toggleSqliteExpanded(id: string) {
  const next = new Set(expandedSqliteIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedSqliteIds.value = next;
}

function canBuildSqliteIngest(src: Source): boolean {
  const stage = sqliteStage(src);
  return (
    src.kind === "sqlite" &&
    (stage === "extracted" || stage === "processed") &&
    src.extractStatus !== "ready" &&
    (src.sqliteSelectedTables?.length ?? 0) > 0
  );
}

async function onSqliteListTables(src: Source) {
  if (sqliteListTablesId.value) return;
  sqliteListTablesId.value = src.id;
  error.value = null;
  try {
    await listSqliteTables(src.id);
    expandedSqliteIds.value = new Set([...expandedSqliteIds.value, src.id]);
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "List tables failed";
  } finally {
    sqliteListTablesId.value = null;
  }
}

async function onBuildSqliteIngestText(src: Source) {
  if (sqliteBuildIngestId.value) return;
  sqliteBuildIngestId.value = src.id;
  error.value = null;
  try {
    await buildSqliteIngestText(src.id);
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Build ingest text failed";
  } finally {
    sqliteBuildIngestId.value = null;
  }
}

async function saveSqliteTableSelection(src: Source, selectedTables: string[]) {
  await patchSqliteTableSelection(src.id, selectedTables);
  await refreshSources();
}

async function onSqliteRowCheckbox(src: Source, checked: boolean) {
  const all = sqliteTableNames(src);
  const next = checked ? all : [];
  error.value = null;
  try {
    await saveSqliteTableSelection(src, next);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Update failed";
  }
}

async function onSqliteTableCheckbox(
  src: Source,
  table: string,
  checked: boolean,
) {
  const set = sqliteSelectedSet(src);
  if (checked) set.add(table);
  else set.delete(table);
  error.value = null;
  try {
    await saveSqliteTableSelection(src, [...set].sort());
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Update failed";
  }
}

async function onProcessData() {
  if (!pickId.value || sqliteProcessBusy.value) return;
  const ids = sources.value
    .filter(
      (s) =>
        s.kind === "sqlite" &&
        sqliteStage(s) === "extracted" &&
        (s.sqliteSelectedTables?.length ?? 0) > 0,
    )
    .map((s) => s.id);
  if (ids.length === 0) return;
  sqliteProcessBusy.value = true;
  error.value = null;
  try {
    const res = await processSqliteBatch(pickId.value, ids);
    await refreshSources();
    error.value = null;
    void res;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Process data failed";
  } finally {
    sqliteProcessBusy.value = false;
  }
}

async function refreshDatasets() {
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

async function refreshSources() {
  if (!pickId.value) {
    sources.value = [];
    return;
  }
  sourcesLoading.value = true;
  try {
    sources.value = await fetchSources(pickId.value);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to load sources";
    if (msg.includes("404")) {
      pickId.value = null;
      clearGrowDatasetId();
      sources.value = [];
      error.value = null;
    } else {
      error.value = msg;
    }
  } finally {
    sourcesLoading.value = false;
  }
}

function applyQueryPreselect() {
  const q = route.query.dataset;
  const id = typeof q === "string" ? q : null;
  if (id && datasets.value.some((d) => d.id === id)) {
    pickId.value = id;
  }
}

function openDeleteDataset(ds: Dataset, event: Event) {
  event.preventDefault();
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
    await deleteDataset(deletedId, { confirmName: deleteTarget.value.name });
    showDeleteDataset.value = false;
    deleteTarget.value = null;
    clearGrowDatasetIdIf(deletedId);
    if (pickId.value === deletedId) {
      pickId.value = null;
      sources.value = [];
    }
    await refreshDatasets();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Delete failed";
  } finally {
    deleteDatasetBusy.value = false;
  }
}

async function onCreateDataset() {
  const name = newName.value.trim();
  if (!name || creating.value) return;
  creating.value = true;
  error.value = null;
  try {
    const ds = await createDataset({ name });
    await refreshDatasets();
    pickId.value = ds.id;
    setGrowDatasetId(ds.id);
    showCreate.value = false;
    newName.value = "";
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Create failed";
  } finally {
    creating.value = false;
  }
}

async function onPreviewUrl() {
  const url = urlDraft.value.trim();
  if (!url || !pickId.value || urlBusy.value) return;
  urlBusy.value = true;
  error.value = null;
  urlPreview.value = null;
  try {
    urlPreview.value = await previewUrlSource(pickId.value, { url });
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Preview failed";
  } finally {
    urlBusy.value = false;
  }
}

async function onAddUrl() {
  const url = urlDraft.value.trim();
  if (!url || !pickId.value || !urlRightsConfirmed.value || urlBusy.value) return;
  urlBusy.value = true;
  error.value = null;
  try {
    await addUrlSource(pickId.value, { url });
    urlDraft.value = "";
    urlPreview.value = null;
    urlRightsConfirmed.value = false;
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Add URL failed";
  } finally {
    urlBusy.value = false;
  }
}

function feedRequestBody() {
  const url = feedDraft.value.trim();
  return {
    url,
    maxEntries: feedMaxEntries.value,
  };
}

async function onPreviewFeed() {
  const url = feedDraft.value.trim();
  if (!url || !pickId.value || feedBusy.value) return;
  feedBusy.value = true;
  error.value = null;
  feedPreview.value = null;
  try {
    feedPreview.value = await previewFeedSource(pickId.value, feedRequestBody());
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Feed preview failed";
  } finally {
    feedBusy.value = false;
  }
}

async function onAddFeed() {
  const url = feedDraft.value.trim();
  if (!url || !pickId.value || !feedRightsConfirmed.value || feedBusy.value) return;
  feedBusy.value = true;
  error.value = null;
  try {
    await addFeedSource(pickId.value, feedRequestBody());
    feedDraft.value = "";
    feedPreview.value = null;
    feedRightsConfirmed.value = false;
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Add feed failed";
  } finally {
    feedBusy.value = false;
  }
}

function addGitHeaderRow() {
  gitHeaderRows.value.push({
    id: nextGitHeaderRowId++,
    name: "",
    value: "",
  });
}

function removeGitHeaderRow(index: number) {
  gitHeaderRows.value = gitHeaderRows.value.filter((_, i) => i !== index);
}

function gitHeadersForRequest() {
  return gitHeaderRows.value
    .filter((row) => row.name.trim())
    .map((row) => ({
      name: row.name.trim(),
      value: row.value.trim(),
    }));
}

function gitRequestBody() {
  const url = gitDraft.value.trim();
  const headers = gitHeadersForRequest();
  const pathPrefix = gitPathPrefixDraft.value.trim();
  return {
    url,
    ref: gitRefDraft.value.trim() || "main",
    maxFiles: gitMaxFiles.value,
    ...(pathPrefix ? { pathPrefix } : {}),
    ...(headers.length > 0 ? { headers } : {}),
  };
}

async function onPreviewGit() {
  const url = gitDraft.value.trim();
  if (!url || !pickId.value || gitBusy.value) return;
  gitBusy.value = true;
  error.value = null;
  gitPreview.value = null;
  try {
    gitPreview.value = await previewGitSource(pickId.value, gitRequestBody());
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Git preview failed";
  } finally {
    gitBusy.value = false;
  }
}

async function onAddGit() {
  const url = gitDraft.value.trim();
  if (!url || !pickId.value || !gitRightsConfirmed.value || gitBusy.value) return;
  gitBusy.value = true;
  error.value = null;
  try {
    await addGitSource(pickId.value, gitRequestBody());
    gitDraft.value = "";
    gitRefDraft.value = "main";
    gitPathPrefixDraft.value = "";
    gitHeaderRows.value = [];
    gitPreview.value = null;
    gitRightsConfirmed.value = false;
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Add git source failed";
  } finally {
    gitBusy.value = false;
  }
}

function addApiHeaderRow() {
  apiHeaderRows.value.push({
    id: nextApiHeaderRowId++,
    name: "",
    value: "",
  });
}

function removeApiHeaderRow(index: number) {
  apiHeaderRows.value = apiHeaderRows.value.filter((_, i) => i !== index);
}

function apiHeadersForRequest() {
  return apiHeaderRows.value
    .filter((row) => row.name.trim())
    .map((row) => ({
      name: row.name.trim(),
      value: row.value.trim(),
    }));
}

function apiRequestBody() {
  const url = apiDraft.value.trim();
  const headers = apiHeadersForRequest();
  return {
    url,
    maxPages: 1,
    ...(headers.length > 0 ? { headers } : {}),
  };
}

async function onPreviewApi() {
  const url = apiDraft.value.trim();
  if (!url || !pickId.value || apiBusy.value) return;
  apiBusy.value = true;
  error.value = null;
  apiPreview.value = null;
  try {
    apiPreview.value = await previewApiSource(pickId.value, apiRequestBody());
  } catch (e) {
    error.value = e instanceof Error ? e.message : "API preview failed";
  } finally {
    apiBusy.value = false;
  }
}

async function onAddApi() {
  const url = apiDraft.value.trim();
  if (!url || !pickId.value || !apiRightsConfirmed.value || apiBusy.value) return;
  apiBusy.value = true;
  error.value = null;
  try {
    await addApiSource(pickId.value, apiRequestBody());
    apiDraft.value = "";
    apiHeaderRows.value = [];
    apiPreview.value = null;
    apiRightsConfirmed.value = false;
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Add API source failed";
  } finally {
    apiBusy.value = false;
  }
}

function onPickFile() {
  fileInput.value?.click();
}

function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files ? Array.from(input.files) : [];
  input.value = "";
  if (files.length === 0 || !pickId.value) return;

  const existing = new Set(pendingFiles.value.map(pendingFileKey));
  for (const file of files) {
    const key = pendingFileKey(file);
    if (!existing.has(key)) {
      pendingFiles.value.push(file);
      existing.add(key);
    }
  }
}

function removePendingFile(file: File) {
  const key = pendingFileKey(file);
  pendingFiles.value = pendingFiles.value.filter((f) => pendingFileKey(f) !== key);
}

function clearPendingFiles() {
  pendingFiles.value = [];
}

async function uploadPendingFiles() {
  if (!pickId.value || fileBusy.value || pendingFiles.value.length === 0) return;

  fileBusy.value = true;
  error.value = null;
  const queue = [...pendingFiles.value];
  const failures: string[] = [];
  try {
    for (const file of queue) {
      try {
        await addFileSource(pickId.value, file);
        pendingFiles.value = pendingFiles.value.filter(
          (f) => pendingFileKey(f) !== pendingFileKey(file),
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Upload failed";
        failures.push(`${file.name}: ${msg}`);
      }
    }
    await refreshSources();
    if (failures.length > 0) {
      error.value =
        failures.length === queue.length
          ? failures.join("; ")
          : `Some uploads failed (${failures.length} of ${queue.length}): ${failures.join("; ")}`;
    }
  } finally {
    fileBusy.value = false;
  }
}

function openRenameSource(src: Source) {
  renameTarget.value = src;
  renameDraft.value = src.label;
  showRenameSource.value = true;
}

async function onConfirmRenameSource() {
  const src = renameTarget.value;
  const label = renameDraft.value.trim();
  if (!src || !label || renameBusy.value) return;
  renameBusy.value = true;
  error.value = null;
  try {
    await patchSourceLabel(src.id, label);
    showRenameSource.value = false;
    renameTarget.value = null;
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Rename failed";
  } finally {
    renameBusy.value = false;
  }
}

async function onRemoveSource(src: Source) {
  if (!canRemoveSource(src) || removingSourceId.value) return;
  removingSourceId.value = src.id;
  error.value = null;
  try {
    await deleteSource(src.id);
    await refreshSources();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Remove failed";
  } finally {
    removingSourceId.value = null;
  }
}

function onContinue() {
  if (!pickId.value || !hasReadySource.value) return;
  setGrowDatasetId(pickId.value);
  void router.push("/grow/ingest");
}

function onPickSqlite() {
  sqliteInput.value?.click();
}

function onSqliteSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = input.files ? Array.from(input.files) : [];
  input.value = "";
  if (files.length === 0 || !pickId.value) return;
  const existing = new Set(pendingSqliteFiles.value.map(pendingFileKey));
  for (const file of files) {
    const key = pendingFileKey(file);
    if (!existing.has(key)) {
      pendingSqliteFiles.value.push(file);
      existing.add(key);
    }
  }
}

function removePendingSqliteFile(file: File) {
  const key = pendingFileKey(file);
  pendingSqliteFiles.value = pendingSqliteFiles.value.filter(
    (f) => pendingFileKey(f) !== key,
  );
}

function clearPendingSqliteFiles() {
  pendingSqliteFiles.value = [];
}

async function uploadPendingSqliteFiles() {
  if (!pickId.value || sqliteBusy.value || pendingSqliteFiles.value.length === 0) return;
  sqliteBusy.value = true;
  error.value = null;
  const queue = [...pendingSqliteFiles.value];
  const failures: string[] = [];
  try {
    for (const file of queue) {
      try {
        await addSqliteSource(pickId.value, file);
        pendingSqliteFiles.value = pendingSqliteFiles.value.filter(
          (f) => pendingFileKey(f) !== pendingFileKey(file),
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Upload failed";
        failures.push(`${file.name}: ${msg}`);
      }
    }
    await refreshSources();
    if (failures.length > 0) {
      error.value =
        failures.length === queue.length
          ? failures.join("; ")
          : `Some uploads failed (${failures.length} of ${queue.length}): ${failures.join("; ")}`;
    }
  } finally {
    sqliteBusy.value = false;
  }
}

watch(pickId, async (id) => {
  pendingFiles.value = [];
  pendingSqliteFiles.value = [];
  if (id) {
    setGrowDatasetId(id);
    await refreshSources();
  } else {
    sources.value = [];
  }
});

onMounted(async () => {
  loadGrowContext();
  await refreshDatasets();
  reconcileGrowDatasetId(datasets.value.map((d) => d.id));
  pickId.value = selectedDatasetId.value;
  applyQueryPreselect();
  if (pickId.value) await refreshSources();
});

watch(
  () => route.query.dataset,
  () => applyQueryPreselect(),
);
</script>

<template>
  <div class="max-w-2xl space-y-4">
    <GrowPillarNav :current="1" :acquire-done="acquireDone" />

    <div>
      <h1 class="m-0 text-lg font-semibold text-color">Acquire</h1>
      <p class="m-0 mt-1 text-sm text-muted-color">
        Pick a dataset, then add a file, SQLite database, or URL.
      </p>
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

    <div
      v-if="loading"
      class="flex justify-center py-12"
      aria-busy="true"
      aria-label="Loading datasets"
    >
      <ProgressSpinner />
    </div>

    <template v-else>
      <section class="space-y-3">
        <h2 class="m-0 text-base font-medium text-color">1.1 Dataset</h2>
        <div class="flex justify-end">
          <Button label="New dataset" severity="secondary" @click="showCreate = true">
            <template #icon>
              <FaIcon :icon="faPlus" />
            </template>
          </Button>
        </div>

        <Card
          v-if="datasets.length === 0"
          class="border border-dashed border-surface shadow-none"
        >
          <template #content>
            <p class="m-0 text-sm text-muted-color">Create a dataset to continue.</p>
          </template>
        </Card>

        <ul v-else class="m-0 list-none space-y-2 p-0">
          <li v-for="ds in datasets" :key="ds.id">
            <div
              class="flex cursor-pointer items-center gap-3 rounded-border border border-surface bg-surface-0 px-3 py-2 dark:border-surface-600 dark:bg-surface-800"
              :class="pickId === ds.id ? 'ring-2 ring-primary' : ''"
              @click="pickId = ds.id"
            >
              <RadioButton
                v-model="pickId"
                :input-id="ds.id"
                name="grow-dataset"
                :value="ds.id"
                @click.stop
              />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium text-color">{{ ds.name }}</span>
                <span class="text-xs text-muted-color">
                  {{ ds.chunkCount }} chunks · {{ ds.status }}
                </span>
              </span>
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
          </li>
        </ul>
      </section>

      <section v-if="pickId" class="space-y-3 border-t border-surface pt-4 dark:border-surface-600">
        <h2 class="m-0 text-base font-medium text-color">1.2 Source</h2>

        <Card class="shadow-none dark:border dark:border-surface-700">
          <template #content>
            <Tabs v-model:value="acquireTab" class="w-full">
              <TabList>
                <Tab value="file">{{ SOURCE_TAB_LABEL.file }}</Tab>
                <Tab value="sqlite">SQLite</Tab>
                <Tab value="url">URL</Tab>
                <Tab value="feed">{{ SOURCE_TAB_LABEL.feed }}</Tab>
                <Tab value="git">{{ SOURCE_TAB_LABEL.git }}</Tab>
                <Tab value="api">REST API</Tab>
              </TabList>
              <TabPanels class="pt-3">
                <TabPanel value="file">
                  <p class="m-0 text-sm text-muted-color">
                    .txt, .md, .pdf, .doc, and .docx — select files, review the list, then
                    upload. PDFs and Word files are text-extracted locally (no OCR).
                  </p>
                  <input
                    ref="fileInput"
                    type="file"
                    multiple
                    accept=".txt,.md,.pdf,.doc,.docx,text/plain,text/markdown,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    class="hidden"
                    @change="onFileSelected"
                  />
                  <div class="mt-2 flex flex-wrap gap-2">
                    <Button
                      label="Choose files"
                      severity="secondary"
                      :disabled="fileBusy"
                      @click="onPickFile"
                    >
                      <template #icon>
                        <FaIcon :icon="faUpload" />
                      </template>
                    </Button>
                    <Button
                      v-if="pendingFiles.length"
                      label="Clear list"
                      severity="secondary"
                      text
                      :disabled="fileBusy"
                      @click="clearPendingFiles"
                    />
                  </div>
                  <ul
                    v-if="pendingFiles.length"
                    class="m-0 mt-3 list-none space-y-2 rounded-border border border-surface p-2 dark:border-surface-600"
                  >
                    <li
                      v-for="file in pendingFiles"
                      :key="pendingFileKey(file)"
                      class="flex items-center gap-2 text-sm"
                    >
                      <span class="min-w-0 flex-1 truncate text-color">{{ file.name }}</span>
                      <span class="shrink-0 text-xs text-muted-color">{{
                        formatBytes(file.size)
                      }}</span>
                      <Button
                        severity="secondary"
                        text
                        rounded
                        aria-label="Remove from list"
                        :disabled="fileBusy"
                        class="!px-2"
                        @click="removePendingFile(file)"
                      >
                        <template #icon>
                          <FaIcon :icon="faXmark" />
                        </template>
                      </Button>
                    </li>
                  </ul>
                  <Button
                    v-if="pendingFiles.length"
                    :label="`Upload ${pendingFiles.length} file${pendingFiles.length === 1 ? '' : 's'}`"
                    class="mt-3"
                    :loading="fileBusy"
                    :disabled="!pickId"
                    @click="uploadPendingFiles"
                  />
                </TabPanel>
                <TabPanel value="sqlite">
                  <p class="m-0 text-sm text-muted-color">
                    Upload <code class="text-xs">.sqlite</code> / <code class="text-xs">.db</code>
                    files, then <strong>List tables</strong> → select → <strong>Process data</strong>
                    → <strong>Build ingest text</strong> (per database).
                  </p>
                  <input
                    ref="sqliteInput"
                    type="file"
                    multiple
                    accept=".sqlite,.db,application/x-sqlite3"
                    class="hidden"
                    @change="onSqliteSelected"
                  />
                  <div class="mt-2 flex flex-wrap gap-2">
                    <Button
                      label="Choose databases"
                      severity="secondary"
                      :disabled="sqliteBusy"
                      @click="onPickSqlite"
                    >
                      <template #icon>
                        <FaIcon :icon="faUpload" />
                      </template>
                    </Button>
                    <Button
                      v-if="pendingSqliteFiles.length"
                      label="Clear list"
                      severity="secondary"
                      text
                      :disabled="sqliteBusy"
                      @click="clearPendingSqliteFiles"
                    />
                  </div>
                  <ul
                    v-if="pendingSqliteFiles.length"
                    class="m-0 mt-3 list-none space-y-2 rounded-border border border-surface p-2 dark:border-surface-600"
                  >
                    <li
                      v-for="file in pendingSqliteFiles"
                      :key="pendingFileKey(file)"
                      class="flex items-center gap-2 text-sm"
                    >
                      <span class="min-w-0 flex-1 truncate text-color">{{ file.name }}</span>
                      <span class="shrink-0 text-xs text-muted-color">{{
                        formatBytes(file.size)
                      }}</span>
                      <Button
                        severity="secondary"
                        text
                        rounded
                        aria-label="Remove from list"
                        :disabled="sqliteBusy"
                        class="!px-2"
                        @click="removePendingSqliteFile(file)"
                      >
                        <template #icon>
                          <FaIcon :icon="faXmark" />
                        </template>
                      </Button>
                    </li>
                  </ul>
                  <Button
                    v-if="pendingSqliteFiles.length"
                    :label="`Upload ${pendingSqliteFiles.length} database${pendingSqliteFiles.length === 1 ? '' : 's'}`"
                    class="mt-3"
                    :loading="sqliteBusy"
                    :disabled="!pickId"
                    @click="uploadPendingSqliteFiles"
                  />
                </TabPanel>
                <TabPanel value="url">
                  <div class="flex flex-col gap-2 sm:flex-row">
                    <InputText
                      v-model="urlDraft"
                      class="w-full flex-1"
                      placeholder="https://…"
                      :disabled="urlBusy"
                    />
                    <Button
                      label="Preview"
                      severity="secondary"
                      :loading="urlBusy"
                      :disabled="!urlDraft.trim()"
                      @click="onPreviewUrl"
                    />
                  </div>
                  <template v-if="urlPreview">
                    <p class="mb-1 mt-3 text-xs text-muted-color">
                      {{ urlPreview.finalUrl }} · {{ urlPreview.charCount }} characters
                    </p>
                    <Textarea
                      :model-value="urlPreview.sample"
                      class="w-full font-mono text-xs"
                      rows="6"
                      readonly
                    />
                    <div class="mt-2 flex items-start gap-2">
                      <Checkbox
                        v-model="urlRightsConfirmed"
                        input-id="url-rights"
                        :binary="true"
                      />
                      <label for="url-rights" class="text-sm text-muted-color">
                        I have the right to copy and index this content.
                      </label>
                    </div>
                    <Button
                      label="Add URL to dataset"
                      class="mt-2"
                      :disabled="!urlRightsConfirmed"
                      :loading="urlBusy"
                      @click="onAddUrl"
                    />
                  </template>
                </TabPanel>
                <TabPanel value="feed">
                  <p class="m-0 text-sm text-muted-color">
                    Snapshot an RSS or Atom feed URL into normalized text (on-demand v1).
                    Same SSRF rules as URL acquire.
                  </p>
                  <div class="mt-2 flex flex-col gap-2">
                    <InputText
                      v-model="feedDraft"
                      class="w-full"
                      placeholder="https://example.com/feed.xml"
                      :disabled="feedBusy"
                    />
                    <div class="flex flex-wrap items-center gap-2">
                      <label class="text-sm text-muted-color" for="feed-max-entries">
                        Max entries
                      </label>
                      <InputNumber
                        id="feed-max-entries"
                        v-model="feedMaxEntries"
                        :min="1"
                        :max="100"
                        :disabled="feedBusy"
                        class="w-28"
                      />
                    </div>
                    <Button
                      label="Preview feed"
                      severity="secondary"
                      :loading="feedBusy"
                      :disabled="!feedDraft.trim()"
                      @click="onPreviewFeed"
                    />
                  </div>
                  <template v-if="feedPreview">
                    <p class="mb-1 mt-3 text-xs text-muted-color">
                      <template v-if="feedPreview.feedTitle">{{ feedPreview.feedTitle }} · </template>
                      {{ feedPreview.finalUrl }} · {{ feedPreview.entryCount }} entries ·
                      {{ feedPreview.charCount }} characters
                      <template v-if="feedPreview.feedFormat">
                        · {{ feedPreview.feedFormat.toUpperCase() }}
                      </template>
                    </p>
                    <Textarea
                      :model-value="feedPreview.sample"
                      class="w-full font-mono text-xs"
                      rows="6"
                      readonly
                    />
                    <div class="mt-2 flex items-start gap-2">
                      <Checkbox
                        v-model="feedRightsConfirmed"
                        input-id="feed-rights"
                        :binary="true"
                      />
                      <label for="feed-rights" class="text-sm text-muted-color">
                        I am allowed to copy and index this feed content.
                      </label>
                    </div>
                    <Button
                      label="Add feed snapshot to dataset"
                      class="mt-2"
                      :disabled="!feedRightsConfirmed"
                      :loading="feedBusy"
                      @click="onAddFeed"
                    />
                  </template>
                </TabPanel>
                <TabPanel value="git">
                  <p class="m-0 text-sm text-muted-color">
                    Snapshot text from a public or private <strong>github.com</strong> repo (per-file
                    via GitHub API — use path prefix on large repos). Private repos: add header
                    <code class="text-xs">Authorization</code> →
                    <code class="text-xs">Bearer &lt;token&gt;</code>.
                  </p>
                  <div class="mt-2 flex flex-col gap-2">
                    <InputText
                      v-model="gitDraft"
                      class="w-full"
                      placeholder="https://github.com/org/THE-LAB"
                      :disabled="gitBusy"
                    />
                    <div class="flex flex-wrap gap-2">
                      <InputText
                        v-model="gitRefDraft"
                        class="min-w-0 flex-1"
                        placeholder="Branch or ref (main)"
                        :disabled="gitBusy"
                      />
                      <InputText
                        v-model="gitPathPrefixDraft"
                        class="min-w-0 flex-1"
                        placeholder="Path prefix (optional, e.g. docs/)"
                        :disabled="gitBusy"
                      />
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                      <label class="text-sm text-muted-color" for="git-max-files">
                        Max files
                      </label>
                      <InputNumber
                        id="git-max-files"
                        v-model="gitMaxFiles"
                        :min="1"
                        :max="500"
                        :disabled="gitBusy"
                        class="w-28"
                      />
                    </div>
                    <p class="m-0 text-xs text-muted-color">Request headers (optional)</p>
                    <div
                      v-for="(row, index) in gitHeaderRows"
                      :key="row.id"
                      class="flex flex-col gap-2 sm:flex-row sm:items-center"
                    >
                      <InputText
                        v-model="row.name"
                        class="w-full sm:flex-1"
                        placeholder="Header name"
                        :disabled="gitBusy"
                      />
                      <InputText
                        v-model="row.value"
                        class="w-full sm:flex-[2]"
                        placeholder="Value"
                        :disabled="gitBusy"
                      />
                      <Button
                        type="button"
                        severity="secondary"
                        text
                        label="Remove"
                        :disabled="gitBusy"
                        @click="removeGitHeaderRow(index)"
                      />
                    </div>
                    <Button
                      type="button"
                      severity="secondary"
                      text
                      label="Add header"
                      class="self-start"
                      :disabled="gitBusy"
                      @click="addGitHeaderRow"
                    />
                    <Button
                      label="Preview snapshot"
                      severity="secondary"
                      :loading="gitBusy"
                      :disabled="!gitDraft.trim()"
                      @click="onPreviewGit"
                    />
                  </div>
                  <template v-if="gitPreview">
                    <p class="mb-1 mt-3 text-xs text-muted-color">
                      <template v-if="gitPreview.repoLabel">{{ gitPreview.repoLabel }} · </template>
                      ref {{ gitPreview.ref }} · {{ gitPreview.fileCount }} files ·
                      {{ gitPreview.charCount }} characters
                    </p>
                    <Textarea
                      :model-value="gitPreview.sample"
                      class="w-full font-mono text-xs"
                      rows="6"
                      readonly
                    />
                    <div class="mt-2 flex items-start gap-2">
                      <Checkbox
                        v-model="gitRightsConfirmed"
                        input-id="git-rights"
                        :binary="true"
                      />
                      <label for="git-rights" class="text-sm text-muted-color">
                        I am allowed to copy and index this repository content.
                      </label>
                    </div>
                    <Button
                      label="Add git snapshot to dataset"
                      class="mt-2"
                      :disabled="!gitRightsConfirmed"
                      :loading="gitBusy"
                      @click="onAddGit"
                    />
                  </template>
                </TabPanel>
                <TabPanel value="api">
                  <p class="m-0 text-sm text-muted-color">
                    GET a JSON snapshot (v1). Add optional request headers such as
                    <code class="text-xs">Authorization</code> or
                    <code class="text-xs">X-API-Key</code>.
                  </p>
                  <div class="mt-2 flex flex-col gap-2">
                    <InputText
                      v-model="apiDraft"
                      class="w-full"
                      placeholder="https://api.example.com/v1/items"
                      :disabled="apiBusy"
                    />
                    <p class="m-0 text-xs text-muted-color">Request headers (optional)</p>
                    <div
                      v-for="(row, index) in apiHeaderRows"
                      :key="row.id"
                      class="flex flex-col gap-2 sm:flex-row sm:items-center"
                    >
                      <InputText
                        v-model="row.name"
                        class="w-full sm:flex-1"
                        placeholder="Header name"
                        :disabled="apiBusy"
                      />
                      <InputText
                        v-model="row.value"
                        class="w-full sm:flex-[2]"
                        placeholder="Value"
                        :disabled="apiBusy"
                      />
                      <Button
                        type="button"
                        severity="secondary"
                        text
                        label="Remove"
                        :disabled="apiBusy"
                        @click="removeApiHeaderRow(index)"
                      />
                    </div>
                    <Button
                      type="button"
                      severity="secondary"
                      text
                      label="Add header"
                      class="self-start"
                      :disabled="apiBusy"
                      @click="addApiHeaderRow"
                    />
                    <Button
                      label="Preview snapshot"
                      severity="secondary"
                      :loading="apiBusy"
                      :disabled="!apiDraft.trim()"
                      @click="onPreviewApi"
                    />
                  </div>
                  <template v-if="apiPreview">
                    <p class="mb-1 mt-3 text-xs text-muted-color">
                      {{ apiPreview.finalUrl }} · {{ apiPreview.charCount }} characters ·
                      {{ apiPreview.recordCount ?? "?" }} records ·
                      {{ apiPreview.pagesFetched }} page(s)
                    </p>
                    <Textarea
                      :model-value="apiPreview.sample"
                      class="w-full font-mono text-xs"
                      rows="6"
                      readonly
                    />
                    <div class="mt-2 flex items-start gap-2">
                      <Checkbox
                        v-model="apiRightsConfirmed"
                        input-id="api-rights"
                        :binary="true"
                      />
                      <label for="api-rights" class="text-sm text-muted-color">
                        I am allowed to copy and index this API data.
                      </label>
                    </div>
                    <Button
                      label="Add API snapshot to dataset"
                      class="mt-2"
                      :disabled="!apiRightsConfirmed"
                      :loading="apiBusy"
                      @click="onAddApi"
                    />
                  </template>
                </TabPanel>
              </TabPanels>
            </Tabs>
          </template>
        </Card>

        <Card v-if="sources.length || sourcesLoading" class="shadow-none">
          <template #title>Sources on this dataset</template>
          <template #content>
            <ProgressSpinner v-if="sourcesLoading" class="mx-auto block w-8" />
            <Tabs v-else v-model:value="sourcesViewTab" class="w-full text-sm">
              <TabList>
                <Tab
                  v-for="group in sourcesByKind"
                  :key="group.kind"
                  :value="group.kind"
                >
                  <span class="inline-flex items-center gap-2">
                    {{ group.label }} ({{ group.items.length }})
                    <span
                      v-if="sourceTabHasPending(group)"
                      v-tooltip.top="'Action needed'"
                      class="inline-block h-2 w-2 shrink-0 rounded-full bg-amber-500 dark:bg-amber-400"
                      aria-label="Pending items"
                    />
                  </span>
                </Tab>
              </TabList>
              <TabPanels class="pt-3">
                <TabPanel
                  v-for="group in sourcesByKind"
                  :key="group.kind"
                  :value="group.kind"
                  class="m-0"
                >
                  <ul
                    class="m-0 list-none space-y-0 rounded-border border border-surface p-0 dark:border-surface-600"
                  >
                    <template v-for="src in group.items" :key="src.id">
                    <li
                      v-if="group.kind !== 'sqlite'"
                      class="flex items-center gap-2 border-b border-surface px-3 py-2 last:border-0 dark:border-surface-600"
                    >
                      <span class="min-w-0 flex-1 truncate text-color" :title="src.label">{{
                        src.label
                      }}</span>
                      <span class="shrink-0 text-xs text-muted-color">
                        {{ sourceStatusText(src) }}
                      </span>
                      <Button
                        severity="secondary"
                        text
                        rounded
                        size="small"
                        class="!px-2"
                        aria-label="Rename source"
                        v-tooltip.top="'Rename'"
                        @click="openRenameSource(src)"
                      >
                        <template #icon>
                          <FaIcon :icon="faPenToSquare" />
                        </template>
                      </Button>
                      <Button
                        v-if="canRemoveSource(src)"
                        severity="danger"
                        text
                        rounded
                        size="small"
                        aria-label="Remove source"
                        :loading="removingSourceId === src.id"
                        :disabled="removingSourceId !== null && removingSourceId !== src.id"
                        class="!px-2"
                        @click="onRemoveSource(src)"
                      >
                        <template #icon>
                          <FaIcon :icon="faXmark" />
                        </template>
                      </Button>
                    </li>
                    <li
                      v-else
                      class="border-b border-surface last:border-0 dark:border-surface-600"
                    >
                      <div class="flex items-center gap-2 px-3 py-2">
                        <Button
                          v-if="sqliteStage(src) === 'pending'"
                          label="List tables"
                          severity="primary"
                          size="small"
                          class="shrink-0"
                          v-tooltip.top="'Load table names for selection and join processing'"
                          :loading="sqliteListTablesId === src.id"
                          :disabled="sqliteListTablesId !== null"
                          @click="onSqliteListTables(src)"
                        >
                          <template #icon>
                            <FaIcon :icon="faTable" />
                          </template>
                        </Button>
                        <Button
                          v-if="canBuildSqliteIngest(src)"
                          label="Build ingest text"
                          severity="secondary"
                          size="small"
                          class="shrink-0"
                          v-tooltip.top="'Dump selected tables to ingest text'"
                          :loading="sqliteBuildIngestId === src.id"
                          :disabled="sqliteBuildIngestId !== null"
                          @click="onBuildSqliteIngestText(src)"
                        />
                        <Checkbox
                          v-if="sqliteStage(src) === 'extracted'"
                          v-tooltip.top="'Include this database in Process data'"
                          :model-value="isSqliteRowChecked(src)"
                          :binary="true"
                          :input-id="`sqlite-row-${src.id}`"
                          :disabled="sqliteProcessBusy"
                          @update:model-value="(v: boolean) => onSqliteRowCheckbox(src, v)"
                        />
                        <span
                          v-else-if="sqliteStage(src) === 'processed'"
                          class="w-6 shrink-0 text-center text-xs font-medium text-muted-color"
                          v-tooltip.top="'Join batch processed'"
                        >
                          ✓
                        </span>
                        <span v-else-if="sqliteStage(src) === 'pending'" class="w-6 shrink-0" aria-hidden="true" />
                        <Button
                          v-if="sqliteTablesListed(src)"
                          severity="secondary"
                          text
                          rounded
                          size="small"
                          class="!px-1"
                          :aria-label="
                            expandedSqliteIds.has(src.id) ? 'Collapse tables' : 'Expand tables'
                          "
                          @click="toggleSqliteExpanded(src.id)"
                        >
                          <template #icon>
                            <FaIcon
                              :icon="
                                expandedSqliteIds.has(src.id) ? faChevronDown : faChevronRight
                              "
                            />
                          </template>
                        </Button>
                        <span
                          class="min-w-0 flex-1 truncate text-color"
                          :title="src.label"
                          >{{ src.label }}</span
                        >
                        <Button
                          severity="secondary"
                          text
                          rounded
                          size="small"
                          class="!px-2"
                          aria-label="Rename database"
                          v-tooltip.top="'Rename'"
                          @click="openRenameSource(src)"
                        >
                          <template #icon>
                            <FaIcon :icon="faPenToSquare" />
                          </template>
                        </Button>
                        <span class="shrink-0 text-xs text-muted-color">
                          {{ sourceStatusText(src) }}
                        </span>
                        <Button
                          v-if="canRemoveSource(src)"
                          severity="danger"
                          text
                          rounded
                          size="small"
                          aria-label="Remove source"
                          :loading="removingSourceId === src.id"
                          :disabled="removingSourceId !== null && removingSourceId !== src.id"
                          class="!px-2"
                          @click="onRemoveSource(src)"
                        >
                          <template #icon>
                            <FaIcon :icon="faXmark" />
                          </template>
                        </Button>
                      </div>
                      <ul
                        v-if="sqliteTablesListed(src) && expandedSqliteIds.has(src.id)"
                        class="m-0 list-none space-y-1 border-t border-surface px-3 py-2 pl-10 dark:border-surface-600"
                      >
                        <li
                          v-for="table in sqliteTableNames(src)"
                          :key="table"
                          class="flex items-center gap-2 text-xs"
                        >
                          <Checkbox
                            :model-value="sqliteSelectedSet(src).has(table)"
                            :binary="true"
                            :input-id="`sqlite-${src.id}-${table}`"
                            :disabled="sqliteStage(src) !== 'extracted'"
                            @update:model-value="
                              (v: boolean) => onSqliteTableCheckbox(src, table, v)
                            "
                          />
                          <label
                            :for="`sqlite-${src.id}-${table}`"
                            class="cursor-pointer text-muted-color"
                            >{{ table }}</label
                          >
                        </li>
                      </ul>
                    </li>
                    </template>
                  </ul>
                  <Button
                    v-if="group.kind === 'sqlite' && showProcessData"
                    label="Process data"
                    severity="help"
                    class="mt-3 w-full sm:w-auto"
                    :loading="sqliteProcessBusy"
                    @click="onProcessData"
                  />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </template>
        </Card>
      </section>

      <Button
        label="Continue to ingest"
        class="w-full sm:w-auto"
        :disabled="!hasReadySource"
        @click="onContinue"
      />
    </template>

    <Dialog
      v-model:visible="showCreate"
      modal
      header="New dataset"
      class="w-full max-w-md"
      :closable="!creating"
    >
      <InputText
        v-model="newName"
        class="w-full"
        placeholder="Dataset name"
        :disabled="creating"
        @keydown.enter.prevent="onCreateDataset"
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
          @click="onCreateDataset"
        />
      </template>
    </Dialog>

    <BbDeleteDatasetDialog
      v-model:visible="showDeleteDataset"
      :dataset="deleteTarget"
      :loading="deleteDatasetBusy"
      @confirm="onConfirmDeleteDataset"
    />

    <Dialog
      v-model:visible="showRenameSource"
      modal
      header="Rename source"
      class="w-full max-w-md"
      :closable="!renameBusy"
      @hide="renameTarget = null"
    >
      <p
        v-if="renameTarget?.originalFilename"
        class="m-0 mb-2 text-xs text-muted-color"
      >
        Uploaded as {{ renameTarget.originalFilename }}
      </p>
      <InputText
        v-model="renameDraft"
        class="w-full"
        placeholder="Display name"
        :disabled="renameBusy"
        @keydown.enter.prevent="onConfirmRenameSource"
      />
      <template #footer>
        <Button
          label="Cancel"
          severity="secondary"
          text
          :disabled="renameBusy"
          @click="showRenameSource = false"
        />
        <Button
          label="Save"
          :loading="renameBusy"
          :disabled="!renameDraft.trim()"
          @click="onConfirmRenameSource"
        />
      </template>
    </Dialog>
  </div>
</template>