<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useRouter } from "vue-router";
import {
  faArrowsRotate,
  faPlay,
  faSpinner,
  faStop,
} from "@fortawesome/free-solid-svg-icons";
import Button from "primevue/button";
import Card from "primevue/card";
import Message from "primevue/message";
import ProgressSpinner from "primevue/progressspinner";
import Tag from "primevue/tag";
import type { ManifestVerify, WsEvent } from "@big-brain/shared";
import {
  fetchChatVariants,
  fetchRuntimeConfig,
  fetchRuntimeStatus,
  verifyManifest,
  type ChatVariantsResponse,
  type RuntimeConfig,
  type RuntimeStatus,
} from "@/api/runtime";
import { fetchTrainingStatus } from "@/api/training";
import { fetchVoices } from "@/api/voices";
import {
  activePersonalityLabel,
  voiceTrainingModeHint,
  type VoiceRegistry,
  type VoiceTrainingStatus,
} from "@big-brain/shared";
import { useAppCapabilities } from "@/composables/useAppCapabilities";
import { useRuntimeStore } from "@/stores/runtime";

const router = useRouter();
const runtimeStore = useRuntimeStore();
const {
  llmBusy: busy,
  activity,
  llmDisplayLabel,
  llmDisplaySeverity,
  llmIntentionallyOffline,
  operationReason,
} = storeToRefs(runtimeStore);
const { capabilities, loadCapabilities } = useAppCapabilities();
const status = ref<RuntimeStatus | null>(null);
const config = ref<RuntimeConfig | null>(null);
const variants = ref<ChatVariantsResponse | null>(null);
const error = ref<string | null>(null);
const loading = ref(false);
const manifestVerify = ref<ManifestVerify | null>(null);
const verifyBusy = ref(false);
const voiceTraining = ref<VoiceTrainingStatus | null>(null);
const voiceRegistry = ref<VoiceRegistry | null>(null);

const customVoiceActiveLabel = computed(() =>
  activePersonalityLabel(voiceRegistry.value, voiceTraining.value?.config ?? null),
);

const customVoiceModeHint = computed(() => {
  const mode = voiceTraining.value?.config.mode ?? "off";
  return voiceTrainingModeHint(mode);
});

const activeVariant = computed(() => {
  if (!variants.value || !config.value) return null;
  return variants.value.variants.find((v) => v.id === config.value!.chatModelVariantId);
});

const llmTransitionBanner = computed(() => {
  if (!llmIntentionallyOffline.value) return null;
  if (operationReason.value === "voice_switch") {
    return "Language model is restarting after a personality change — failed health checks are expected until loading finishes.";
  }
    if (runtimeStore.llmPhase === "warming") {
      return "Running a short test completion so the first chat is faster — this can take up to a minute on a cold GPU.";
    }
    return "Language model is starting or stopping — failed health checks are expected until the operation finishes.";
});

async function refresh() {
  loading.value = true;
  error.value = null;
  try {
    const [s, c, v, tr, voices] = await Promise.all([
      fetchRuntimeStatus(),
      fetchRuntimeConfig(),
      fetchChatVariants(),
      fetchTrainingStatus().catch(() => null),
      fetchVoices().catch(() => null),
    ]);
    status.value = s;
    config.value = c;
    variants.value = v;
    voiceTraining.value = tr;
    voiceRegistry.value = voices;
    runtimeStore.applyProbedStatus(s);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Failed to load runtime";
    status.value = null;
  } finally {
    loading.value = false;
  }
}

async function onVerifyManifest() {
  verifyBusy.value = true;
  error.value = null;
  try {
    manifestVerify.value = await verifyManifest();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Manifest verify failed";
    manifestVerify.value = null;
  } finally {
    verifyBusy.value = false;
  }
}

async function onStart() {
  error.value = null;
  try {
    await runtimeStore.requestStart("manual");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Start failed";
  }
}

async function onStop() {
  error.value = null;
  try {
    await runtimeStore.requestStop("manual");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Stop failed";
  }
}

watch(
  () => runtimeStore.llmPhase,
  (phase) => {
    if (phase === "ready" || phase === "stopped" || phase === "error") {
      void refresh();
    }
  },
);

onMounted(() => {
  void loadCapabilities();
  void refresh();
});

function severity(ok: boolean | undefined) {
  return ok ? "success" : "danger";
}

function formatEvent(e: WsEvent) {
  return `${e.type}${e.payload?.message ? `: ${String(e.payload.message)}` : ""}`;
}
</script>

<template>
  <div class="max-w-2xl space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <p class="m-0 text-muted-color">
        Manage the embedded LLM from the app — live updates over WebSocket.
      </p>
      <Button
        label="Refresh"
        :loading="loading"
        severity="secondary"
        @click="refresh"
      >
        <template #icon>
          <FaIcon :icon="faArrowsRotate" />
        </template>
        <template #loadingicon>
          <FaIcon :icon="faSpinner" spin />
        </template>
      </Button>
    </div>

    <Message v-if="error" severity="error" :closable="false" class="w-full">
      {{ error }}
    </Message>

    <Message
      v-if="llmTransitionBanner"
      severity="info"
      :closable="false"
      class="w-full"
    >
      {{ llmTransitionBanner }}
    </Message>

    <Card
      v-if="activeVariant"
      class="shadow-none dark:border dark:border-surface-700"
    >
      <template #title>Chat model</template>
      <template #subtitle>
        {{ variants?.family }} · active:
        <strong>{{ activeVariant.label }}</strong> ({{ config?.activeChatModelId }})
      </template>
      <template #content>
        <p class="m-0 text-sm text-muted-color">{{ activeVariant.tagline }}</p>
        <p class="mt-2 mb-0 text-sm text-color">
          Target weights:
          <code class="text-xs">{{ activeVariant.hfModelId }}</code>
        </p>
        <p class="mt-2 mb-0 text-xs text-muted-color">
          Inference: {{ variants?.inferenceEngine }} — first start may download
          weights and use GPU VRAM (watch Activity while loading).
        </p>
      </template>
    </Card>

    <Card class="shadow-none dark:border dark:border-surface-700">
      <template #title>Custom voice</template>
      <template #content>
        <template v-if="voiceTraining">
          <p class="m-0 text-sm text-muted-color">
            Active:
            <strong class="text-color">{{ customVoiceActiveLabel }}</strong>
            <span class="text-muted-color"> · {{ customVoiceModeHint }}</span>
          </p>
          <p class="m-0 mt-2 text-sm text-muted-color">
            Personality changes restart the model automatically when you save on Agent.
          </p>
        </template>
        <p
          v-else-if="capabilities?.personality.available === false"
          class="m-0 text-sm text-muted-color"
        >
          {{ capabilities.personality.unavailableMessage }}
        </p>
        <Button
          label="Personality"
          class="mt-2"
          severity="secondary"
          size="small"
          outlined
          @click="router.push('/personality')"
        />
      </template>
    </Card>

    <div class="flex flex-wrap gap-2">
      <Button
        label="Verify manifest"
        severity="secondary"
        outlined
        :loading="verifyBusy"
        @click="onVerifyManifest"
      />
      <Button
        label="Start LLM"
        :loading="busy"
        :disabled="busy || status?.llm.ok"
        @click="onStart"
      >
        <template #icon>
          <FaIcon :icon="faPlay" />
        </template>
      </Button>
      <Button
        label="Stop LLM"
        severity="secondary"
        :loading="busy"
        :disabled="busy || !status?.llm.ok"
        @click="onStop"
      >
        <template #icon>
          <FaIcon :icon="faStop" />
        </template>
      </Button>
    </div>

    <div
      v-if="loading && !status"
      class="flex justify-center py-12"
      aria-busy="true"
      aria-label="Loading runtime status"
    >
      <ProgressSpinner />
    </div>

    <Card
      v-else-if="status"
      class="shadow-none dark:border dark:border-surface-700"
    >
      <template #title>Runtime status</template>
      <template #content>
        <div class="space-y-4">
          <div class="flex items-center gap-2">
            <span class="font-medium text-color">Overall</span>
            <Tag :value="status.overall" severity="info" />
          </div>

          <ul class="m-0 list-none space-y-3 p-0">
            <li class="flex items-center justify-between gap-4">
              <span class="text-color">API</span>
              <Tag
                :value="status.api.ok ? 'OK' : 'Down'"
                :severity="severity(status.api.ok)"
              />
            </li>
            <li class="flex items-center justify-between gap-4">
              <span class="text-color">
                Chroma
                <span
                  v-if="status.chroma.latencyMs"
                  class="text-xs text-muted-color"
                >
                  ({{ status.chroma.latencyMs }} ms)
                </span>
              </span>
              <Tag
                :value="
                  status.chroma.ok ? 'Reachable' : status.chroma.message ?? 'Down'
                "
                :severity="severity(status.chroma.ok)"
              />
            </li>
            <li class="flex flex-col gap-1">
              <div class="flex items-center justify-between gap-4">
                <span class="text-color">
                  Chat (llm-chat)
                  <span
                    v-if="status.llm.latencyMs"
                    class="text-xs text-muted-color"
                  >
                    ({{ status.llm.latencyMs }} ms)
                  </span>
                </span>
                <Tag
                  :value="llmDisplayLabel"
                  :severity="llmDisplaySeverity"
                />
              </div>
              <p
                v-if="status.llm.models?.length"
                class="m-0 text-sm text-muted-color"
              >
                Models: {{ status.llm.models.join(", ") }}
              </p>
            </li>
            <li class="flex flex-col gap-1">
              <div class="flex items-center justify-between gap-4">
                <span class="text-color">
                  Embed (llm-embed)
                  <span
                    v-if="status.embed.latencyMs"
                    class="text-xs text-muted-color"
                  >
                    ({{ status.embed.latencyMs }} ms)
                  </span>
                </span>
                <Tag
                  :value="status.embed.ok ? 'Reachable' : status.embed.message ?? 'Down'"
                  :severity="severity(status.embed.ok)"
                />
              </div>
              <p
                v-if="status.embed.models?.length"
                class="m-0 text-sm text-muted-color"
              >
                Models: {{ status.embed.models.join(", ") }}
              </p>
            </li>
          </ul>
        </div>
      </template>
    </Card>

    <Card
      v-if="manifestVerify"
      class="shadow-none dark:border dark:border-surface-700"
    >
      <template #title>Manifest verify</template>
      <template #content>
        <Tag
          :value="manifestVerify.ok ? 'OK' : 'Check messages'"
          :severity="manifestVerify.ok ? 'success' : 'warn'"
          class="mb-2"
        />
        <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
          <li v-for="(m, i) in manifestVerify.messages" :key="i">{{ m }}</li>
          <li v-if="!manifestVerify.messages.length">No issues reported.</li>
        </ul>
        <p class="m-0 mt-2 text-xs text-muted-color">{{ manifestVerify.embedNote }}</p>
      </template>
    </Card>

    <Card
      v-if="activity.length"
      class="shadow-none dark:border dark:border-surface-700"
    >
      <template #title>Activity</template>
      <template #content>
        <ul class="m-0 max-h-48 list-none space-y-1 overflow-y-auto p-0 text-sm">
          <li
            v-for="item in activity"
            :key="item.id"
            class="text-muted-color font-mono text-xs"
          >
            {{ formatEvent(item) }}
          </li>
        </ul>
      </template>
    </Card>
  </div>
</template>