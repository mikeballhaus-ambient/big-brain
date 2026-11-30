<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import type { CompanionSummary } from "@big-brain/shared";
import Button from "primevue/button";
import Card from "primevue/card";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Slider from "primevue/slider";
import Message from "primevue/message";
import ProgressSpinner from "primevue/progressspinner";
import Tag from "primevue/tag";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import MultiSelect from "primevue/multiselect";
import BrainSummary from "@/components/BrainSummary.vue";
import type { VoiceJobUiProgress } from "@/composables/useVoiceJobProgress";
import { useAppProcessingTask } from "@/composables/useAppProcessingTask";
import BbFieldHint from "@/components/BbFieldHint.vue";
import { fetchDatasets } from "@/api/datasets";
import { fetchMcpServers } from "@/api/mcp-servers";
import {
  fetchCompanionSummary,
  patchCompanion,
} from "@/api/companion";
import { useAppCapabilities } from "@/composables/useAppCapabilities";
import {
  activateVoice,
  fetchVoices,
  useDefaultVoice,
  useVoice,
} from "@/api/voices";
import { fetchTrainingStatus, syncCompanionVoicePrompt } from "@/api/training";
import { useRuntimeStore } from "@/stores/runtime";
import type {
  Dataset,
  VoiceRegistry,
  VoiceTrainingConfig,
} from "@big-brain/shared";
import { DEFAULT_STANDARD_VOICE_ID } from "@big-brain/shared";

const router = useRouter();
const route = useRoute();
const runtimeStore = useRuntimeStore();
const { llmDisplayLabel, llmPhase, probedStatus } = storeToRefs(runtimeStore);

const loading = ref(true);
const saving = ref(false);
const error = ref<string | null>(null);
const success = ref<string | null>(null);
const summary = ref<CompanionSummary | null>(null);
const allDatasets = ref<Dataset[]>([]);

const systemPrompt = ref("");
const ragTopK = ref(8);
const temperature = ref(0.7);
const defaultMcpServerIds = ref<string[]>([]);
const mcpServerOptions = ref<{ label: string; value: string }[]>([]);
const detachBusyId = ref<string | null>(null);
const voicePromptOk = ref<boolean | null>(null);
const styleBusy = ref(false);
const voiceRegistry = ref<VoiceRegistry | null>(null);
const voiceTrainingConfig = ref<VoiceTrainingConfig | null>(null);
/** Personality committed on the server (merged voice or default). */
const appliedActiveVoiceId = ref<string | null>(null);
/** Dropdown selection; applied on Save. */
const pendingPersonality = ref(DEFAULT_STANDARD_VOICE_ID);

function resolvedAppliedPersonalityId(id: string | null): string {
  return id ?? DEFAULT_STANDARD_VOICE_ID;
}
const agentConfigTab = ref<"instructions" | "knowledge">("instructions");
const saveStepMessage = ref<string | null>(null);
const saveAwaitingLlm = ref(false);

const { capabilities, loadCapabilities } = useAppCapabilities();
const voiceTrainingAvailable = computed(
  () => capabilities.value?.personality.available !== false,
);

const readyVoices = computed(() =>
  (voiceRegistry.value?.voices ?? []).filter((v) => v.status === "ready"),
);

const personalityVoices = computed(() =>
  (voiceRegistry.value?.voices ?? []).filter((v) =>
    Boolean(v.description?.trim()),
  ),
);

const activeVoiceName = computed(() => {
  const id = appliedActiveVoiceId.value;
  if (!id) return null;
  return voiceRegistry.value?.voices.find((v) => v.id === id)?.name ?? null;
});

const personalityOptions = computed(() => [
  { label: "Standard voice", value: DEFAULT_STANDARD_VOICE_ID },
  ...personalityVoices.value
    .filter((v) => v.id !== DEFAULT_STANDARD_VOICE_ID)
    .map((v) => ({
      label: v.status === "ready" ? v.name : `${v.name} (prompt)`,
      value: v.id,
    })),
]);

const selectedPersonality = computed({
  get: () => pendingPersonality.value,
  set: () => {
    /* updated via onPersonalityChange */
  },
});

const personalityDirty = computed(
  () =>
    pendingPersonality.value !==
    resolvedAppliedPersonalityId(appliedActiveVoiceId.value),
);

const knowledgeTabLabel = computed(() => {
  const n = summary.value?.datasets.length ?? 0;
  return n > 0 ? `Knowledge (${n})` : "Knowledge";
});

const agentSaveActive = computed(() => saving.value || saveAwaitingLlm.value);

const agentSaveProgress = computed((): VoiceJobUiProgress => ({
  message: saveAwaitingLlm.value
    ? llmDisplayLabel.value
    : (saveStepMessage.value ?? "Saving agent settings…"),
  barMode: "indeterminate",
}));

useAppProcessingTask("agent-save", agentSaveActive, agentSaveProgress, {
  source: "Agent",
  fallbackMessage: "Saving agent settings…",
});

const unattachedDatasets = computed(() => {
  const attached = new Set(summary.value?.companion.datasetIds ?? []);
  return allDatasets.value.filter(
    (d) => !attached.has(d.id) && d.status === "ready" && d.chunkCount > 0,
  );
});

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

async function reload(options?: { silent?: boolean }) {
  if (!options?.silent) loading.value = true;
  error.value = null;
  try {
    await loadCapabilities();
    const [s, list, mcps, train, voices] = await Promise.all([
      fetchCompanionSummary(),
      fetchDatasets(),
      fetchMcpServers().catch(() => []),
      fetchTrainingStatus().catch(() => null),
      fetchVoices().catch(() => null),
    ]);
    voicePromptOk.value = train?.companionUsesVoicePrompt ?? null;
    voiceRegistry.value = voices;
    voiceTrainingConfig.value = train?.config ?? null;
    appliedActiveVoiceId.value =
      train?.config.mode === "merged" && train.config.activeVoiceId
        ? train.config.activeVoiceId
        : voices?.activeVoiceId ?? null;
    pendingPersonality.value = resolvedAppliedPersonalityId(
      appliedActiveVoiceId.value,
    );
    summary.value = s;
    allDatasets.value = list;
    systemPrompt.value = s.companion.systemPrompt;
    ragTopK.value = s.companion.ragTopK;
    temperature.value = Math.min(1, Math.max(0, s.companion.temperature));
    defaultMcpServerIds.value = [...(s.companion.defaultMcpServerIds ?? [])];
    mcpServerOptions.value = mcps
      .filter((m) => m.enabled)
      .map((m) => ({ label: m.name, value: m.id }));
  } catch (e) {
    if (!options?.silent) {
      error.value = e instanceof Error ? e.message : "Failed to load";
    }
  } finally {
    if (!options?.silent) loading.value = false;
  }
}

function onPersonalityChange(value: string) {
  if (value === pendingPersonality.value) return;
  error.value = null;
  success.value = null;
  pendingPersonality.value = value;
}

async function applyRecommendedStyle() {
  styleBusy.value = true;
  error.value = null;
  try {
    const r = await syncCompanionVoicePrompt();
    voicePromptOk.value = r.status.companionUsesVoicePrompt;
    systemPrompt.value = r.companion.systemPrompt;
    success.value = "Default system prompt applied — review below and Save if it looks right.";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not update chat style";
  } finally {
    styleBusy.value = false;
  }
}

async function saveProfile() {
  saving.value = true;
  saveAwaitingLlm.value = false;
  saveStepMessage.value = "Saving agent settings…";
  error.value = null;
  success.value = null;
  const applyPersonality = personalityDirty.value;
  try {
    if (applyPersonality) {
      saveStepMessage.value = "Applying personality…";
      if (pendingPersonality.value === DEFAULT_STANDARD_VOICE_ID) {
        await useDefaultVoice();
      } else {
        const voice = voiceRegistry.value?.voices.find(
          (v) => v.id === pendingPersonality.value,
        );
        if (voice?.status === "ready") {
          await useVoice(pendingPersonality.value);
        } else {
          await activateVoice(pendingPersonality.value);
        }
      }
    }
    saveStepMessage.value = "Writing instructions…";
    await patchCompanion({
      systemPrompt: systemPrompt.value,
      ragTopK: ragTopK.value,
      temperature: temperature.value,
      defaultMcpServerIds: defaultMcpServerIds.value,
    });
    if (applyPersonality) {
      saveStepMessage.value = "Restarting language model…";
      saveAwaitingLlm.value = true;
      const restart = await runtimeStore.restartForVoiceSwitch();
      if (restart === "unavailable") {
        throw new Error(
          "Settings saved but the language model did not restart. Try Settings → Runtime.",
        );
      }
      const ready = await runtimeStore.waitForLlmReady();
      saveAwaitingLlm.value = false;
      if (!ready) {
        throw new Error(
          llmPhase.value === "error"
            ? (runtimeStore.lastLlmError ??
                "Language model restart failed. See Settings → Runtime.")
            : probedStatus.value?.llm.ok === false
              ? "Language model is not running — open Settings → Runtime and start it, or Save again."
              : "Language model is still starting — check Settings → Runtime.",
        );
      }
      success.value = "Agent settings saved. Language model is ready for chat.";
    } else {
      success.value = "Agent settings saved.";
    }
    await reload({ silent: true });
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Save failed";
    if (applyPersonality) {
      runtimeStore.clearLlmOperation();
      await reload({ silent: true });
    }
  } finally {
    saving.value = false;
    saveAwaitingLlm.value = false;
    saveStepMessage.value = null;
  }
}

async function detach(datasetId: string) {
  detachBusyId.value = datasetId;
  error.value = null;
  try {
    await patchCompanion({ removeDatasetIds: [datasetId] });
    await reload();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Detach failed";
  } finally {
    detachBusyId.value = null;
  }
}

async function attach(datasetId: string) {
  error.value = null;
  try {
    await patchCompanion({ addDatasetIds: [datasetId] });
    await reload();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Attach failed";
  }
}

onMounted(async () => {
  await reload();
  const qVoice = route.query.voice;
  if (typeof qVoice === "string" && qVoice.length > 0) {
    const ready = readyVoices.value.some((v) => v.id === qVoice);
    if (ready) {
      pendingPersonality.value = qVoice;
    }
    success.value =
      route.query.llm === "restarting"
        ? "Custom voice is selected — language model is restarting. Open Chat when Settings → Runtime shows the LLM as ready."
        : "Custom voice is selected. Restart the language model under Settings → Runtime if chat still uses the old model.";
    await router.replace({ name: "agent" });
  }
});
</script>

<template>
  <div class="max-w-2xl space-y-4">
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Message v-if="success" severity="success" :closable="false">{{ success }}</Message>

    <div v-if="loading" class="flex justify-center py-12">
      <ProgressSpinner />
    </div>

    <template v-else-if="summary">
      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Brain summary</template>
        <template #content>
          <BrainSummary :summary="summary" />
        </template>
      </Card>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Chat personality</template>
        <template #content>
          <p class="m-0 text-sm text-muted-color">
            Personality tone is edited only under Personality. Chat uses that description plus
            base instructions below—never two conflicting copies.
          </p>
          <label class="mb-1 mt-3 block text-sm font-medium text-color">Active personality</label>
          <Select
            :model-value="selectedPersonality"
            :options="personalityOptions"
            option-label="label"
            option-value="value"
            class="w-full"
            :disabled="(personalityOptions.length <= 1 && !personalityVoices.length) || saving"
            @update:model-value="onPersonalityChange"
          />
          <p v-if="!personalityVoices.length" class="m-0 mt-2 text-sm text-muted-color">
            No personalities with a description yet.
            <Button
              label="Create one"
              link
              class="!p-0 align-baseline"
              @click="router.push('/personality')"
            />
          </p>
          <Button
            v-else
            label="Manage personalities"
            class="mt-2"
            severity="secondary"
            text
            size="small"
            @click="router.push('/personality')"
          />
          <p
            v-if="personalityDirty"
            class="m-0 mt-2 text-sm text-muted-color"
          >
            Save to apply this personality and reload the language model.
          </p>
          <p
            v-if="!voiceTrainingAvailable"
            class="m-0 mt-2 text-xs text-muted-color"
          >
            Adapter training needs a GPU; you can still build datasets under Personality.
          </p>
        </template>
      </Card>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #content>
          <Tabs v-model:value="agentConfigTab" class="w-full">
            <TabList>
              <Tab value="instructions">Instructions</Tab>
              <Tab value="knowledge">{{ knowledgeTabLabel }}</Tab>
            </TabList>
            <TabPanels class="pt-3">
              <TabPanel value="instructions">
                <div class="space-y-3">
                  <div>
                    <BbFieldHint
                      label="Base instructions"
                      hint="Always-on behavior for chat. If a personality is active, its tone comes from Personality → description."
                    />
                    <Message
                      v-if="activeVoiceName"
                      severity="info"
                      :closable="false"
                      class="mt-2 w-full text-sm"
                    >
                      Active personality:
                      <strong class="font-medium text-color">{{ activeVoiceName }}</strong>
                      — edit tone under
                      <Button
                        label="Personality"
                        link
                        class="!p-0 align-baseline"
                        @click="router.push('/personality')"
                      />.
                    </Message>
                    <Textarea
                      v-model="systemPrompt"
                      rows="6"
                      class="w-full font-mono text-sm"
                      auto-resize
                    />
                    <div
                      v-if="voicePromptOk === false"
                      class="mt-2 flex flex-wrap items-center gap-2"
                    >
                      <p class="m-0 text-xs text-muted-color">
                        Your instructions are an older preset.
                      </p>
                      <Button
                        label="Use Big Brain default"
                        size="small"
                        severity="secondary"
                        text
                        :loading="styleBusy"
                        @click="applyRecommendedStyle"
                      />
                    </div>
                  </div>
                  <div>
                    <BbFieldHint
                      label="Temperature"
                      hint="Optional: lower stays more factual; higher is more creative. Retrieval from attached knowledge is automatic—you do not need to tune it here."
                    />
                    <div class="mt-2 flex items-center gap-3">
                      <Slider
                        v-model="temperature"
                        class="min-w-0 flex-1"
                        :min="0"
                        :max="1"
                        :step="0.05"
                      />
                      <span
                        class="w-10 shrink-0 text-right font-mono text-sm text-muted-color tabular-nums"
                        aria-live="polite"
                      >
                        {{ temperature.toFixed(2) }}
                      </span>
                    </div>
                  </div>
                  <div class="mt-3">
                    <BbFieldHint
                      label="Default tools for new chats"
                      hint="Which MCP servers are selected when you open a new chat tab. Change per tab anytime in chat."
                    />
                    <MultiSelect
                      v-model="defaultMcpServerIds"
                      :options="mcpServerOptions"
                      option-label="label"
                      option-value="value"
                      placeholder="All enabled MCP servers"
                      display="chip"
                      class="mt-1 w-full"
                      :disabled="mcpServerOptions.length === 0"
                    />
                  </div>
                  <Button
                    label="Save"
                    :loading="saving"
                    :disabled="saving"
                    @click="saveProfile"
                  />
                </div>
              </TabPanel>
              <TabPanel value="knowledge">
                <p class="m-0 text-sm text-muted-color">
                  Attached datasets are searched automatically when you chat. Use the Knowledge tab
                  in chat to turn retrieval on or off for a tab, or limit which datasets apply.
                </p>
                <DataTable
                  v-if="summary.datasets.length"
                  :value="summary.datasets"
                  size="small"
                  class="mt-3 text-sm"
                >
                  <Column field="name" header="Dataset" />
                  <Column field="chunkCount" header="Chunks" style="width: 6rem" />
                  <Column header="Status" style="width: 7rem">
                    <template #body="{ data }">
                      <Tag :value="data.status" :severity="statusSeverity(data.status)" />
                    </template>
                  </Column>
                  <Column header="" style="width: 8rem">
                    <template #body="{ data }">
                      <Button
                        label="Open"
                        text
                        size="small"
                        @click="
                          router.push({ name: 'dataset-detail', params: { id: data.id } })
                        "
                      />
                    </template>
                  </Column>
                  <Column header="" style="width: 6rem">
                    <template #body="{ data }">
                      <Button
                        label="Detach"
                        severity="danger"
                        text
                        size="small"
                        :loading="detachBusyId === data.id"
                        @click="detach(data.id)"
                      />
                    </template>
                  </Column>
                </DataTable>
                <p v-else class="m-0 mt-3 text-sm text-muted-color">
                  Nothing attached yet. Ingest a source in Grow brain or attach a ready dataset
                  below.
                </p>
                <section
                  v-if="unattachedDatasets.length"
                  class="mt-4 border-t border-surface pt-4 dark:border-surface-600"
                >
                  <p class="m-0 text-sm font-medium text-color">Attach another dataset</p>
                  <ul class="m-0 mt-2 list-none space-y-2 p-0">
                    <li
                      v-for="ds in unattachedDatasets"
                      :key="ds.id"
                      class="flex items-center justify-between gap-2 text-sm"
                    >
                      <span class="text-color"
                        >{{ ds.name }} · {{ ds.chunkCount }} chunks</span
                      >
                      <Button label="Attach" size="small" @click="attach(ds.id)" />
                    </li>
                  </ul>
                </section>
              </TabPanel>
            </TabPanels>
          </Tabs>
        </template>
      </Card>

      <div class="flex flex-wrap gap-2">
        <Button label="Back to chat" @click="router.push('/chat')" />
        <Button
          label="Grow brain"
          severity="secondary"
          outlined
          @click="router.push('/grow/acquire')"
        />
      </div>
    </template>
  </div>
</template>