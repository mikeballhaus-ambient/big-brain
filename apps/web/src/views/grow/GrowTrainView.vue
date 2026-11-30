<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { faDatabase, faWandMagicSparkles } from "@fortawesome/free-solid-svg-icons";
import type { VoiceAdapter, VoiceRegistry } from "@big-brain/shared";
import Button from "primevue/button";
import Card from "primevue/card";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressSpinner from "primevue/progressspinner";
import { useAppProcessingTask } from "@/composables/useAppProcessingTask";
import Tag from "primevue/tag";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Textarea from "primevue/textarea";
import {
  createVoice,
  deleteVoice,
  fetchVoiceExamples,
  fetchVoices,
  generateVoiceDataset,
  improveVoiceDescription,
  installVoice,
  patchVoice,
  prepareVoice,
  replaceVoiceExamples,
  cancelVoiceJob,
  trainVoice,
  useDefaultVoice,
  useVoice,
  voiceStatusLabel,
} from "@/api/voices";
import { useRuntimeStore } from "@/stores/runtime";
import { useAppCapabilities } from "@/composables/useAppCapabilities";
import { useIndeterminateProgress } from "@/composables/useIndeterminateProgress";
import {
  applyVoiceJobProgressEvent,
  type VoiceJobUiProgress,
} from "@/composables/useVoiceJobProgress";
import { VoiceJobCancelledError, type SseProgress } from "@/lib/read-sse-post";

const router = useRouter();
const runtimeStore = useRuntimeStore();
const { capabilities, loadCapabilities } = useAppCapabilities();

/** GPU train/install only — describe, improve, and dataset always work */
const voiceTrainingAvailable = computed(
  () => capabilities.value?.personality.available !== false,
);
const voiceTrainingHint = computed(
  () =>
    capabilities.value?.personality.unavailableMessage ??
    "Training the adapter on this computer needs an NVIDIA GPU and Docker.",
);

const loading = ref(true);
const registry = ref<VoiceRegistry | null>(null);
const selectedId = ref<string | null>(null);
const actionError = ref<string | null>(null);
const actionSuccess = ref<string | null>(null);
const actionBusy = ref(false);
const prepareBusy = ref(false);
const trainBusy = ref(false);
const installBusy = ref(false);
const stopTrainBusy = ref(false);
const stopInstallBusy = ref(false);
const trainJobAbort = ref<AbortController | null>(null);
const installJobAbort = ref<AbortController | null>(null);
const useVoiceBusy = ref(false);

const showCreate = ref(false);
const showDeleteConfirm = ref(false);
const newVoiceName = ref("");

const voiceDescription = ref("");
const improveBusy = ref(false);
const datasetBusy = ref(false);
const datasetSuccess = ref<string | null>(null);
const trainSuccess = ref<string | null>(null);
const installSuccess = ref<string | null>(null);
const useVoiceStepMessage = ref<string | null>(null);

type VoiceWorkflowStep = "describe" | "prepare" | "train" | "install" | "use";
const VOICE_WORKFLOW_STEPS: VoiceWorkflowStep[] = [
  "describe",
  "prepare",
  "train",
  "install",
  "use",
];
const voiceWorkflowTab = ref<VoiceWorkflowStep>("describe");

const datasetStatus = ref<string | null>(null);
const trainingJsonl = ref("");
const trainingBundleLineCount = ref(0);
const examplesSaveBusy = ref(false);
const examplesLoadError = ref<string | null>(null);
const trainUiProgress = ref<VoiceJobUiProgress | null>(null);
const installUiProgress = ref<VoiceJobUiProgress | null>(null);

const improveProgress = useIndeterminateProgress([
  { afterMs: 0, label: "Sending your draft to the model…" },
  { afterMs: 5_000, label: "Rewriting tone and pacing…" },
  { afterMs: 15_000, label: "Almost done — updating the description…" },
]);

const trainProgress = useIndeterminateProgress([
  { afterMs: 0, label: "Connecting to the training worker…" },
  { afterMs: 8_000, label: "Docker may be pulling the training image…" },
  { afterMs: 45_000, label: "LoRA training often takes several minutes on GPU…" },
  { afterMs: 180_000, label: "Still training — check Docker logs if this seems stuck…" },
]);

const installProgress = useIndeterminateProgress([
  { afterMs: 0, label: "Connecting to the merge worker…" },
  { afterMs: 12_000, label: "Merging adapter weights into the chat model…" },
  { afterMs: 60_000, label: "Merge can take a few minutes…" },
]);

const trainLastServerProgressAt = ref(0);
const installLastServerProgressAt = ref(0);

watch(trainProgress.label, (label) => {
  if (!trainBusy.value || !label) return;
  const ui = trainUiProgress.value;
  if (ui?.barMode === "determinate") return;
  if (Date.now() - trainLastServerProgressAt.value < 4000) return;
  trainUiProgress.value = { message: label, barMode: "indeterminate" };
});

watch(installProgress.label, (label) => {
  if (!installBusy.value || !label) return;
  const ui = installUiProgress.value;
  if (ui?.barMode === "determinate") return;
  if (Date.now() - installLastServerProgressAt.value < 4000) return;
  installUiProgress.value = { message: label, barMode: "indeterminate" };
});

const selectedVoice = computed(() =>
  registry.value?.voices.find((v) => v.id === selectedId.value) ?? null,
);

function voiceStepSatisfied(step: VoiceWorkflowStep, v: VoiceAdapter): boolean {
  switch (step) {
    case "describe":
      return (v.exportLineCount ?? 0) > 0;
    case "prepare":
      return v.exampleCount > 0;
    case "train":
      return v.status === "trained" || v.status === "installing" || v.status === "ready";
    case "install":
      return v.status === "ready";
    case "use":
      return registry.value?.activeVoiceId === v.id;
  }
}

const voiceStepDone = computed(() => {
  const v = selectedVoice.value;
  const done = {} as Record<VoiceWorkflowStep, boolean>;
  for (const step of VOICE_WORKFLOW_STEPS) {
    done[step] = v ? voiceStepSatisfied(step, v) : false;
  }
  return done;
});

function defaultVoiceWorkflowTab(): VoiceWorkflowStep {
  const v = selectedVoice.value;
  if (!v) return "describe";
  for (const step of VOICE_WORKFLOW_STEPS) {
    if (!voiceStepSatisfied(step, v)) return step;
  }
  return "use";
}

function voiceTabClass(step: VoiceWorkflowStep): string {
  return voiceStepDone.value[step] ? "bb-voice-tab--done" : "";
}

async function loadTrainingExamples() {
  const id = selectedId.value;
  if (!id) {
    trainingJsonl.value = "";
    trainingBundleLineCount.value = 0;
    examplesLoadError.value = null;
    return;
  }
  examplesLoadError.value = null;
  try {
    const r = await fetchVoiceExamples(id);
    trainingJsonl.value = r.jsonl;
    trainingBundleLineCount.value = r.bundleLineCount;
  } catch (e) {
    examplesLoadError.value = e instanceof Error ? e.message : "Could not load examples";
    trainingJsonl.value = "";
    trainingBundleLineCount.value = 0;
  }
}

async function onSaveTrainingExamples() {
  const voice = selectedVoice.value;
  if (!voice) return;
  examplesSaveBusy.value = true;
  actionError.value = null;
  try {
    const r = await replaceVoiceExamples(voice.id, trainingJsonl.value);
    registry.value = r.registry;
    trainingJsonl.value = r.jsonl;
    trainingBundleLineCount.value = r.bundleLineCount;
    actionSuccess.value = `Saved ${r.lineCount} training example${r.lineCount === 1 ? "" : "s"}. Run Prepare before Train.`;
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not save examples";
  } finally {
    examplesSaveBusy.value = false;
  }
}

watch(selectedId, () => {
  voiceWorkflowTab.value = defaultVoiceWorkflowTab();
  void loadTrainingExamples();
});

const trainStepDoneMessage = computed(() => {
  if (trainSuccess.value) return trainSuccess.value;
  const s = selectedVoice.value?.status;
  if (s === "trained") return "Training complete — adapter saved. Open the Install tab next.";
  if (s === "installing" || s === "ready") return "Adapter trained.";
  return null;
});

const installStepDoneMessage = computed(() => {
  if (installSuccess.value) return installSuccess.value;
  const v = selectedVoice.value;
  if (v?.status === "ready") {
    return "Successfully installed.";
  }
  return null;
});

const hasGeneratedDataset = computed(
  () => (selectedVoice.value?.exportLineCount ?? 0) > 0,
);

const datasetButtonLabel = computed(() =>
  hasGeneratedDataset.value ? "Recreate voice dataset" : "Create voice dataset",
);

const canRunTrain = computed(() => {
  const v = selectedVoice.value;
  if (!v || !voiceTrainingAvailable.value) return false;
  if (v.status === "draft" || v.exampleCount < 1) return false;
  return true;
});

const canRunInstall = computed(() => {
  const v = selectedVoice.value;
  if (!v || !voiceTrainingAvailable.value) return false;
  return (
    v.status === "trained" ||
    v.status === "ready" ||
    v.status === "failed" ||
    v.status === "installing"
  );
});

const trainButtonLabel = computed(() => {
  const s = selectedVoice.value?.status;
  if (s === "trained" || s === "ready") return "Train again";
  return "Train this voice";
});

const installButtonLabel = computed(() =>
  selectedVoice.value?.status === "ready" ? "Install again" : "Install",
);

const personalityJobActive = computed(
  () =>
    trainBusy.value ||
    installBusy.value ||
    useVoiceBusy.value ||
    datasetBusy.value ||
    improveBusy.value,
);

const personalityJobProgress = computed((): VoiceJobUiProgress => {
  if (trainBusy.value) {
    return (
      trainUiProgress.value ?? {
        message: trainProgress.label.value || "Training voice…",
        barMode: "indeterminate",
      }
    );
  }
  if (installBusy.value) {
    return (
      installUiProgress.value ?? {
        message: installProgress.label.value || "Installing voice…",
        barMode: "indeterminate",
      }
    );
  }
  if (useVoiceBusy.value) {
    return { message: "Applying voice for chat…", barMode: "indeterminate" };
  }
  if (datasetBusy.value) {
    return {
      message: datasetStatus.value ?? "Creating voice dataset…",
      barMode: "indeterminate",
    };
  }
  if (improveBusy.value) {
    return {
      message: improveProgress.label.value || "Improving description…",
      barMode: "indeterminate",
    };
  }
  return { message: "Working…", barMode: "indeterminate" };
});

useAppProcessingTask("personality", personalityJobActive, personalityJobProgress, {
  source: "Personality",
  fallbackMessage: "Working…",
});

function syncDescriptionFromRegistry() {
  const v = registry.value?.voices.find((x) => x.id === selectedId.value);
  if (v) voiceDescription.value = v.description ?? "";
}

async function reload() {
  registry.value = await fetchVoices();
  if (selectedId.value && !registry.value.voices.some((v) => v.id === selectedId.value)) {
    selectedId.value = null;
  }
  syncDescriptionFromRegistry();
  await loadTrainingExamples();
}

function closeVoiceDetail() {
  selectedId.value = null;
  voiceDescription.value = "";
  datasetSuccess.value = null;
  actionError.value = null;
}

/** Hide stale failure state when starting train/install (API clears on its own when the job starts). */
function clearVoiceJobBanners(voiceId: string) {
  actionError.value = null;
  actionSuccess.value = null;
  if (!registry.value) return;
  const idx = registry.value.voices.findIndex((v) => v.id === voiceId);
  if (idx < 0) return;
  const v = registry.value.voices[idx]!;
  if (!v.errorMessage && v.status !== "failed") return;
  const voices = [...registry.value.voices];
  voices[idx] = {
    ...v,
    errorMessage: undefined,
    status: v.status === "failed" ? "ready_to_train" : v.status,
  };
  registry.value = { ...registry.value, voices };
}

async function load() {
  loading.value = true;
  try {
    await loadCapabilities(true);
    await reload();
  } finally {
    loading.value = false;
  }
}

async function onCreateVoice() {
  const name = newVoiceName.value.trim();
  if (!name) return;
  actionBusy.value = true;
  actionError.value = null;
  try {
    const r = await createVoice(name);
    registry.value = r.registry;
    selectedId.value = r.voice.id;
    showCreate.value = false;
    newVoiceName.value = "";
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not create voice";
  } finally {
    actionBusy.value = false;
  }
}

function selectVoice(v: VoiceAdapter) {
  if (selectedId.value === v.id) {
    closeVoiceDetail();
    return;
  }
  selectedId.value = v.id;
  voiceDescription.value = v.description ?? "";
  datasetSuccess.value = null;
}

async function onDeleteVoice() {
  const voice = selectedVoice.value;
  if (!voice) return;
  actionBusy.value = true;
  actionError.value = null;
  try {
    const r = await deleteVoice(voice.id);
    registry.value = r.registry;
    if (r.warnings?.length) {
      actionError.value = r.warnings.join(" ");
    }
    showDeleteConfirm.value = false;
    closeVoiceDetail();
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not delete voice";
  } finally {
    actionBusy.value = false;
  }
}

async function persistDescription() {
  const voice = selectedVoice.value;
  if (!voice) return;
  const next = voiceDescription.value.trim();
  if (next === (voice.description ?? "").trim()) return;
  try {
    const r = await patchVoice(voice.id, { description: next });
    registry.value = r.registry;
  } catch {
    /* non-blocking; user sees errors on explicit actions */
  }
}

async function onImproveDescription() {
  const voice = selectedVoice.value;
  const draft = voiceDescription.value.trim();
  if (!voice || !draft) return;
  improveBusy.value = true;
  actionError.value = null;
  actionSuccess.value = null;
  datasetSuccess.value = null;
  improveProgress.start();
  try {
    const r = await improveVoiceDescription(voice.id, draft);
    voiceDescription.value = r.description;
    registry.value = r.registry;
    actionSuccess.value = "Description updated.";
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not improve description";
  } finally {
    improveProgress.stop();
    improveBusy.value = false;
  }
}

async function onCreateVoiceDataset() {
  const voice = selectedVoice.value;
  const draft = voiceDescription.value.trim();
  if (!voice || !draft) return;
  await persistDescription();
  datasetBusy.value = true;
  actionError.value = null;
  actionSuccess.value = null;
  datasetSuccess.value = null;
  datasetStatus.value = "Connecting…";
  try {
    const r = await generateVoiceDataset(voice.id, draft, (ev) => {
      if (ev.message) datasetStatus.value = ev.message;
    });
    registry.value = r.registry;
    await reload();
    const msg = `Created ${r.linesWritten} training examples for this voice.`;
    actionSuccess.value = msg;
    datasetSuccess.value = msg;
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not create voice dataset";
    await reload();
  } finally {
    datasetStatus.value = null;
    datasetBusy.value = false;
  }
}

async function onPrepare() {
  const voice = selectedVoice.value;
  if (!voice) return;
  await persistDescription();
  prepareBusy.value = true;
  actionError.value = null;
  actionSuccess.value = null;
  try {
    const r = await prepareVoice(voice.id);
    registry.value = r.registry;
    await reload();
    const n = r.voice.exampleCount;
    if (n > 0) {
      actionSuccess.value = `Prepared ${n} training examples (starter + your dataset). Ready to train.`;
    } else {
      actionError.value =
        "Prepare finished but the bundle is empty. Recreate the dataset or check API data directory.";
    }
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Prepare failed";
    await reload();
  } finally {
    prepareBusy.value = false;
  }
}

async function onTrain() {
  const voice = selectedVoice.value;
  if (!voice) return;
  clearVoiceJobBanners(voice.id);
  trainSuccess.value = null;
  trainBusy.value = true;
  trainUiProgress.value = { message: "Connecting…", barMode: "indeterminate" };
  trainProgress.start();
  trainJobAbort.value = new AbortController();
  const onTrainProgress = (ev: SseProgress) => {
    trainLastServerProgressAt.value = Date.now();
    applyVoiceJobProgressEvent(trainUiProgress, ev, trainProgress.label);
  };
  try {
    const r = await trainVoice(voice.id, onTrainProgress, trainJobAbort.value.signal);
    registry.value = r.registry;
    trainSuccess.value = "Training complete — adapter saved. Continue with Install below.";
    actionSuccess.value = null;
    await loadCapabilities(true);
    await reload();
  } catch (e) {
    if (e instanceof VoiceJobCancelledError) {
      const reg = e.payload?.registry as VoiceRegistry | undefined;
      if (reg) registry.value = reg;
      else await reload();
      trainSuccess.value = null;
      actionError.value = null;
    } else if (e instanceof Error && e.name === "AbortError") {
      await reload();
    } else {
      actionError.value = e instanceof Error ? e.message : "Training failed";
      await reload();
    }
  } finally {
    trainJobAbort.value = null;
    trainProgress.stop();
    trainUiProgress.value = null;
    trainBusy.value = false;
    stopTrainBusy.value = false;
  }
}

async function onStopTrain() {
  const voice = selectedVoice.value;
  if (!voice || !trainBusy.value) return;
  stopTrainBusy.value = true;
  try {
    const r = await cancelVoiceJob(voice.id, "train");
    registry.value = r.registry;
    trainJobAbort.value?.abort();
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not stop training";
  } finally {
    stopTrainBusy.value = false;
  }
}

async function onInstall() {
  const voice = selectedVoice.value;
  if (!voice) return;
  clearVoiceJobBanners(voice.id);
  installSuccess.value = null;
  installBusy.value = true;
  installUiProgress.value = { message: "Connecting…", barMode: "indeterminate" };
  installProgress.start();
  installJobAbort.value = new AbortController();
  const onInstallProgress = (ev: SseProgress) => {
    installLastServerProgressAt.value = Date.now();
    applyVoiceJobProgressEvent(installUiProgress, ev, installProgress.label);
  };
  try {
    const r = await installVoice(voice.id, onInstallProgress, installJobAbort.value.signal);
    registry.value = r.registry;
    installSuccess.value = "Successfully installed.";
    actionSuccess.value = null;
    await loadCapabilities(true);
    await reload();
  } catch (e) {
    if (e instanceof VoiceJobCancelledError) {
      const reg = e.payload?.registry as VoiceRegistry | undefined;
      if (reg) registry.value = reg;
      else await reload();
      installSuccess.value = null;
      actionError.value = null;
    } else if (e instanceof Error && e.name === "AbortError") {
      await reload();
    } else {
      actionError.value = e instanceof Error ? e.message : "Install failed";
      await reload();
    }
  } finally {
    installJobAbort.value = null;
    installProgress.stop();
    installUiProgress.value = null;
    installBusy.value = false;
    stopInstallBusy.value = false;
  }
}

async function onStopInstall() {
  const voice = selectedVoice.value;
  if (!voice || !installBusy.value) return;
  stopInstallBusy.value = true;
  try {
    const r = await cancelVoiceJob(voice.id, "install");
    registry.value = r.registry;
    installJobAbort.value?.abort();
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not stop install";
  } finally {
    stopInstallBusy.value = false;
  }
}

async function onUseVoice() {
  const voice = selectedVoice.value;
  if (!voice) return;
  useVoiceBusy.value = true;
  actionError.value = null;
  actionSuccess.value = null;
  useVoiceStepMessage.value = null;
  try {
    const r = await useVoice(voice.id);
    registry.value = r.registry;
    await reload();
    useVoiceStepMessage.value = "Applying voice and restarting the language model…";
    const llm = await runtimeStore.restartForVoiceSwitch();
    const restarting = llm !== "unavailable";
    useVoiceStepMessage.value = restarting
      ? `${voice.name} is active — language model is restarting (may take a few minutes).`
      : `${voice.name} is active — could not restart the language model automatically.`;
    await router.push({
      name: "agent",
      query: {
        voice: voice.id,
        ...(restarting ? { llm: "restarting" } : {}),
      },
    });
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not switch voice";
  } finally {
    useVoiceBusy.value = false;
  }
}

async function onUseDefault() {
  actionBusy.value = true;
  actionError.value = null;
  try {
    const r = await useDefaultVoice();
    registry.value = r.registry;
    actionSuccess.value = "Using standard voice.";
    await reload();
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : "Could not switch voice";
  } finally {
    actionBusy.value = false;
  }
}

function statusSeverity(
  status: VoiceAdapter["status"],
): "success" | "info" | "warn" | "danger" | "secondary" {
  if (status === "ready") return "success";
  if (status === "failed") return "danger";
  if (status === "training" || status === "installing") return "info";
  if (status === "ready_to_train" || status === "trained") return "warn";
  return "secondary";
}

onMounted(() => {
  void load();
});
</script>

<template>
  <div class="max-w-2xl space-y-4">
    <div v-if="loading" class="flex justify-center py-8">
      <ProgressSpinner />
    </div>

    <template v-else>
      <Message
        v-if="actionSuccess"
        severity="success"
        :closable="true"
        class="text-sm"
        @close="actionSuccess = null"
      >
        {{ actionSuccess }}
      </Message>
      <Message
        v-if="actionError"
        severity="error"
        :closable="true"
        class="text-sm"
        @close="actionError = null"
      >
        {{ actionError }}
      </Message>
      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Your voices</template>
        <template #subtitle>
          Create and train voices that change how your agent sounds.
        </template>
        <template #content>
          <p class="m-0 text-sm text-muted-color">
            Each voice is separate. Select one to set it up, or click the selected voice again to
            close the steps.
          </p>

          <Button
            label="Create new voice"
            class="mt-3"
            @click="showCreate = true"
          />

          <ul
            v-if="registry?.voices.length"
            class="m-0 mt-4 list-none space-y-2 p-0"
          >
            <li
              v-for="v in registry.voices"
              :key="v.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-border border border-surface px-3 py-2 dark:border-surface-600"
              :class="
                v.id === selectedId ? 'border-primary bg-primary/5 dark:border-primary' : ''
              "
            >
              <button
                type="button"
                class="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
                @click="selectVoice(v)"
              >
                <span class="font-medium text-color">{{ v.name }}</span>
                <Tag
                  class="ml-2!"
                  :value="voiceStatusLabel(v.status)"
                  :severity="statusSeverity(v.status)"
                />
                <Tag
                  v-if="registry.activeVoiceId === v.id"
                  class="ml-1!"
                  value="In use"
                  severity="success"
                />
              </button>
            </li>
          </ul>
          <p v-else class="m-0 mt-3 text-sm text-muted-color">
            No voices yet. Create one to get started.
          </p>

          <Button
            v-if="registry?.activeVoiceId"
            label="Use standard voice"
            class="mt-3"
            severity="secondary"
            text
            size="small"
            :disabled="actionBusy"
            @click="onUseDefault"
          />
        </template>
      </Card>

      <Card
        v-if="selectedVoice"
        class="shadow-none dark:border dark:border-surface-700"
      >
        <template #title>{{ selectedVoice.name }}</template>
        <template #content>
          <p class="m-0 text-sm text-muted-color">
            Work through the tabs in order. Completed steps are highlighted on the tab bar.
            Starter examples are always included when you prepare.
          </p>

          <Tabs v-model:value="voiceWorkflowTab" class="bb-voice-workflow-tabs mt-4 w-full">
            <TabList>
              <Tab value="describe" :class="voiceTabClass('describe')">Describe</Tab>
              <Tab value="prepare" :class="voiceTabClass('prepare')">Prepare</Tab>
              <Tab value="train" :class="voiceTabClass('train')">Train</Tab>
              <Tab value="install" :class="voiceTabClass('install')">Install</Tab>
              <Tab value="use" :class="voiceTabClass('use')">Use in chat</Tab>
            </TabList>
            <TabPanels class="pt-4 text-sm">
              <TabPanel value="describe">
              <p class="m-0 font-medium text-color">Describe this voice</p>
              <p class="m-0 mt-1 text-muted-color">
                Tone, pacing, and habits — plain language is fine. Type a draft, then
                Improve with model before you create the dataset.
              </p>
              <Textarea
                v-model="voiceDescription"
                class="mt-2 w-full"
                rows="5"
                auto-resize
                placeholder="Example: Warm and concise. Uses everyday words, one idea per sentence. Admits limits honestly without sounding apologetic."
                maxlength="8000"
                @blur="persistDescription"
              />
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  size="small"
                  label="Improve with model"
                  severity="secondary"
                  outlined
                  :loading="improveBusy"
                  :disabled="!voiceDescription.trim() || datasetBusy"
                  @click="onImproveDescription"
                >
                  <template #icon>
                    <FaIcon :icon="faWandMagicSparkles" class="bb-menu-fa-icon" />
                  </template>
                </Button>
                <Button
                  size="small"
                  :label="datasetButtonLabel"
                  :loading="datasetBusy"
                  :disabled="!voiceDescription.trim() || improveBusy"
                  @click="onCreateVoiceDataset"
                >
                  <template #icon>
                    <FaIcon :icon="faDatabase" class="bb-menu-fa-icon" />
                  </template>
                </Button>
              </div>
              <Message
                v-if="selectedVoice.exportLineCount"
                severity="info"
                :closable="false"
                class="mt-2 text-sm"
              >
                {{
                  selectedVoice.exportLineCount
                }}
                generated example{{ selectedVoice.exportLineCount === 1 ? "" : "s" }} saved for
                this voice. Run Prepare to merge them with starter examples.
              </Message>
              <div
                v-if="improveBusy && improveProgress.label"
                class="mt-2 flex items-center gap-2 text-sm text-muted-color"
              >
                <ProgressSpinner style="width: 1.125rem; height: 1.125rem" stroke-width="4" />
                <span>{{ improveProgress.label }}</span>
              </div>
              <div
                v-if="datasetBusy && datasetStatus"
                class="mt-2 flex items-center gap-2 text-sm text-muted-color"
                role="status"
                aria-live="polite"
              >
                <ProgressSpinner style="width: 1.125rem; height: 1.125rem" stroke-width="4" />
                <span>{{ datasetStatus }}</span>
              </div>
              <Message
                v-if="datasetSuccess"
                severity="success"
                :closable="false"
                class="mt-2"
              >
                {{ datasetSuccess }}
              </Message>

              <div class="mt-4 border-t border-surface-200 pt-4 dark:border-surface-700">
                <p class="m-0 font-medium text-color">Training examples (JSONL)</p>
                <p class="m-0 mt-1 text-muted-color">
                  One JSON object per line, each with a
                  <code class="text-xs">messages</code> array (system, user, assistant). Save
                  replaces all export files for this voice. Run <strong>Prepare</strong> again
                  before <strong>Train</strong>.
                </p>
                <Textarea
                  v-model="trainingJsonl"
                  class="mt-2 w-full font-mono text-xs leading-relaxed"
                  rows="14"
                  auto-resize
                  spellcheck="false"
                  placeholder='{"messages":[{"role":"system","content":"..."},{"role":"user","content":"..."},{"role":"assistant","content":"..."}]}'
                />
                <div class="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    size="small"
                    label="Save examples"
                    :loading="examplesSaveBusy"
                    @click="onSaveTrainingExamples"
                  />
                  <Button
                    size="small"
                    label="Reload from disk"
                    severity="secondary"
                    text
                    :disabled="examplesSaveBusy"
                    @click="loadTrainingExamples"
                  />
                </div>
                <Message
                  v-if="examplesLoadError"
                  severity="error"
                  :closable="false"
                  class="mt-2 text-sm"
                >
                  {{ examplesLoadError }}
                </Message>
                <Message
                  v-else-if="trainingBundleLineCount > 0"
                  severity="secondary"
                  :closable="false"
                  class="mt-2 text-sm"
                >
                  Last prepared bundle: {{ trainingBundleLineCount }} line{{
                    trainingBundleLineCount === 1 ? "" : "s"
                  }}
                  (includes global starter examples). Re-run Prepare after you edit JSONL above.
                </Message>
              </div>
              </TabPanel>

              <TabPanel value="prepare">
              <p class="m-0 font-medium text-color">Prepare</p>
              <p class="m-0 mt-1 text-muted-color">
                Merges starter examples with this voice’s dataset. Chat always builds the live
                system prompt from base instructions + this voice’s description.
              </p>
              <Message
                v-if="selectedVoice.exampleCount"
                severity="success"
                :closable="false"
                class="mt-2 text-sm"
              >
                Bundle ready — {{ selectedVoice.exampleCount }} training example{{
                  selectedVoice.exampleCount === 1 ? "" : "s"
                }}
                (starter + your exports).
              </Message>
              <Button
                class="mt-2"
                size="small"
                label="Prepare"
                :loading="prepareBusy"
                @click="onPrepare"
              />
              </TabPanel>

              <TabPanel value="train">
              <p class="m-0 font-medium text-color">Train</p>
              <p class="m-0 mt-1 text-muted-color">
                Creates the voice adapter on this computer (may take a long time).
              </p>
              <Message
                v-if="!voiceTrainingAvailable"
                severity="warn"
                :closable="false"
                class="mt-2 text-sm"
              >
                {{ voiceTrainingHint }}
              </Message>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  size="small"
                  :label="trainButtonLabel"
                  :loading="
                    trainBusy && (!trainUiProgress || trainUiProgress.barMode === 'indeterminate')
                  "
                  :disabled="!canRunTrain || trainBusy"
                  @click="onTrain"
                />
                <Button
                  v-if="trainBusy"
                  size="small"
                  label="Stop training"
                  severity="danger"
                  outlined
                  :loading="stopTrainBusy"
                  :disabled="stopTrainBusy"
                  @click="onStopTrain"
                />
              </div>
              <Message
                v-if="trainStepDoneMessage && !trainBusy"
                severity="success"
                :closable="false"
                class="mt-2 text-sm"
              >
                {{ trainStepDoneMessage }}
              </Message>
              </TabPanel>

              <TabPanel value="install">
              <p class="m-0 font-medium text-color">Install</p>
              <p class="m-0 mt-1 text-muted-color">
                Makes the trained voice available to the chat model.
              </p>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  size="small"
                  :label="installButtonLabel"
                  :loading="
                    installBusy &&
                    (!installUiProgress || installUiProgress.barMode === 'indeterminate')
                  "
                  :disabled="!canRunInstall || installBusy"
                  @click="onInstall"
                />
                <Button
                  v-if="installBusy"
                  size="small"
                  label="Stop install"
                  severity="danger"
                  outlined
                  :loading="stopInstallBusy"
                  :disabled="stopInstallBusy"
                  @click="onStopInstall"
                />
              </div>
              <Message
                v-if="installStepDoneMessage && !installBusy"
                severity="success"
                :closable="false"
                class="mt-2 text-sm"
              >
                {{ installStepDoneMessage }}
              </Message>
              </TabPanel>

              <TabPanel value="use">
              <p class="m-0 font-medium text-color">Use in chat</p>
              <p class="m-0 mt-1 text-muted-color">
                Applies this personality on Agent and restarts the language model so merged weights load.
              </p>
              <Message
                v-if="useVoiceStepMessage && !useVoiceBusy"
                severity="success"
                :closable="false"
                class="mt-2 text-sm"
              >
                {{ useVoiceStepMessage }}
              </Message>
              <div class="mt-2 flex flex-wrap gap-2">
                <Button
                  size="small"
                  label="Use this voice"
                  :loading="useVoiceBusy"
                  :disabled="
                    selectedVoice.status !== 'ready' ||
                    useVoiceBusy ||
                    registry?.activeVoiceId === selectedVoice.id
                  "
                  @click="onUseVoice"
                />
                <Button
                  size="small"
                  severity="secondary"
                  outlined
                  label="Try in chat"
                  @click="router.push('/chat')"
                />
              </div>
              </TabPanel>
            </TabPanels>
          </Tabs>

          <Message
            v-if="selectedVoice.errorMessage"
            severity="warn"
            :closable="false"
            class="mt-3"
          >
            {{ selectedVoice.errorMessage }}
          </Message>

          <div
            class="mt-4 flex flex-wrap items-center gap-2 border-t border-surface pt-4 dark:border-surface-600"
          >
            <Button
              label="Close"
              size="small"
              severity="secondary"
              outlined
              :disabled="
                actionBusy ||
                prepareBusy ||
                trainBusy ||
                installBusy ||
                useVoiceBusy ||
                improveBusy ||
                datasetBusy
              "
              @click="closeVoiceDetail"
            />
            <Button
              label="Delete this voice"
              size="small"
              severity="danger"
              outlined
              :disabled="
                actionBusy ||
                prepareBusy ||
                trainBusy ||
                installBusy ||
                useVoiceBusy ||
                improveBusy ||
                datasetBusy
              "
              @click="showDeleteConfirm = true"
            />
            <span class="text-xs text-muted-color">
              Close hides setup steps; delete removes this voice and its training files.
            </span>
          </div>
        </template>
      </Card>
    </template>

    <Dialog
      v-model:visible="showDeleteConfirm"
      modal
      header="Delete this voice?"
      class="w-full max-w-md"
    >
      <p class="m-0 text-sm text-color">
        <strong>{{ selectedVoice?.name }}</strong> and its descriptions, generated examples, and
        trained files will be removed. This cannot be undone.
      </p>
      <template #footer>
        <Button
          label="Cancel"
          severity="secondary"
          text
          @click="showDeleteConfirm = false"
        />
        <Button
          label="Delete"
          severity="danger"
          :loading="actionBusy"
          @click="onDeleteVoice"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="showCreate"
      modal
      header="Create new voice"
      class="w-full max-w-md"
    >
      <p class="m-0 text-sm text-muted-color">
        Give this voice a name you will recognize — for example “Warm and brief” or “Technical
        tutor”.
      </p>
      <InputText
        v-model="newVoiceName"
        class="mt-3 w-full"
        placeholder="Voice name"
        maxlength="80"
        @keyup.enter="onCreateVoice"
      />
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="showCreate = false" />
        <Button
          label="Create"
          :loading="actionBusy"
          :disabled="!newVoiceName.trim()"
          @click="onCreateVoice"
        />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.bb-voice-workflow-tabs :deep(.p-tab.bb-voice-tab--done:not(.p-tab-active)) {
  background: color-mix(in srgb, var(--p-green-500) 18%, transparent);
  color: var(--p-green-900);
}

html.bb-dark .bb-voice-workflow-tabs :deep(.p-tab.bb-voice-tab--done:not(.p-tab-active)) {
  background: color-mix(in srgb, var(--p-green-400) 18%, transparent);
  color: var(--p-green-100);
}

.bb-voice-workflow-tabs :deep(.p-tab.bb-voice-tab--done.p-tab-active) {
  border-color: color-mix(in srgb, var(--p-green-500) 40%, transparent);
  background: color-mix(in srgb, var(--p-green-500) 28%, transparent);
  color: var(--p-green-950);
}

html.bb-dark .bb-voice-workflow-tabs :deep(.p-tab.bb-voice-tab--done.p-tab-active) {
  border-color: color-mix(in srgb, var(--p-green-400) 50%, transparent);
  background: color-mix(in srgb, var(--p-green-400) 28%, transparent);
  color: var(--p-green-50);
}
</style>