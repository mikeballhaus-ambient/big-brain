<script setup lang="ts">
import { onMounted, ref } from "vue";
import Card from "primevue/card";
import Select from "primevue/select";
import ToggleSwitch from "primevue/toggleswitch";
import Button from "primevue/button";
import Message from "primevue/message";
import BbFieldHint from "@/components/BbFieldHint.vue";
import type {
  EcanEffectiveConfig,
  EcanToolResultOffloadMode,
  NcpBenchArm,
} from "@big-brain/shared";
import {
  fetchCompetenceCatalog,
  fetchEcanLab,
  NCP_BENCH_ARM_LABELS,
  patchEcanLab,
  programTemplateSelectOptions,
  resetEcanLab,
} from "@/api/ecan";

const loading = ref(false);
const saving = ref(false);
const resetting = ref(false);
const error = ref<string | null>(null);
const success = ref<string | null>(null);
const patchable = ref(true);
const effective = ref<EcanEffectiveConfig | null>(null);

const local = ref({
  ecanReference: true,
  compactCompiler: false,
  assuranceProfile: "standard" as "standard" | "high-assurance" | "baseline",
  ncpBenchmarkMode: true,
  defaultNcpBenchArm: "ecan" as NcpBenchArm,
  chatApplyDefaultBenchArm: false,
  chatPromptDebug: false,
  toolResultOffload: "hybrid" as EcanToolResultOffloadMode,
  assuranceProgramTemplateId: undefined as string | undefined,
});

const programTemplateOptions = ref<Array<{ label: string; value: string }>>([]);

const assuranceOptions = [
  { label: "Standard (zero-spawn)", value: "standard" },
  { label: "High-assurance (signed MCP)", value: "high-assurance" },
  { label: "Baseline (reporting only)", value: "baseline" },
];

const armOptions = (Object.keys(NCP_BENCH_ARM_LABELS) as NcpBenchArm[]).map(
  (id) => ({ label: NCP_BENCH_ARM_LABELS[id], value: id }),
);

const offloadOptions: Array<{
  label: string;
  value: EcanToolResultOffloadMode;
}> = [
  { label: "Hybrid (pointers — savings)", value: "hybrid" },
  { label: "Pointer (always)", value: "pointer" },
  { label: "Inline (no offload)", value: "inline" },
];

function applyEffectiveToLocal(
  e: EcanEffectiveConfig,
  assuranceProgramTemplateId?: string,
) {
  local.value = {
    ecanReference: e.ecanReference,
    compactCompiler: e.compactCompiler,
    assuranceProfile: e.assuranceProfile,
    ncpBenchmarkMode: e.ncpBenchmarkMode,
    defaultNcpBenchArm: (e.defaultNcpBenchArm ?? "ecan") as NcpBenchArm,
    chatApplyDefaultBenchArm: e.chatApplyDefaultBenchArm,
    chatPromptDebug: e.chatPromptDebug,
    toolResultOffload: e.toolResultOffload,
    assuranceProgramTemplateId,
  };
}

const emit = defineEmits<{ effective: [EcanEffectiveConfig] }>();

async function refresh() {
  loading.value = true;
  error.value = null;
  try {
    const [data, catalog] = await Promise.all([
      fetchEcanLab(),
      fetchCompetenceCatalog().catch(() => null),
    ]);
    if (catalog) {
      programTemplateOptions.value = programTemplateSelectOptions(catalog);
    }
    if (!data) {
      patchable.value = false;
      error.value = "ECAN lab is turned off on the server. Enable it in deployment settings, then refresh.";
      return;
    }
    patchable.value = true;
    effective.value = data.effective;
    emit("effective", data.effective);
    applyEffectiveToLocal(
      data.effective,
      data.stored.assuranceProgramTemplateId ?? undefined,
    );
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Failed to load ECAN lab";
  } finally {
    loading.value = false;
  }
}

async function save() {
  saving.value = true;
  error.value = null;
  try {
    const data = await patchEcanLab({
      ecanReference: local.value.ecanReference,
      compactCompiler: local.value.compactCompiler,
      assuranceProfile: local.value.assuranceProfile,
      ncpBenchmarkMode: local.value.ncpBenchmarkMode,
      defaultNcpBenchArm: local.value.defaultNcpBenchArm,
      chatApplyDefaultBenchArm: local.value.chatApplyDefaultBenchArm,
      chatPromptDebug: local.value.chatPromptDebug,
      toolResultOffload: local.value.toolResultOffload,
      assuranceProgramTemplateId: local.value.assuranceProgramTemplateId,
    });
    effective.value = data.effective;
    emit("effective", data.effective);
    applyEffectiveToLocal(
      data.effective,
      data.stored.assuranceProgramTemplateId ?? undefined,
    );
    success.value = "Lab overrides saved.";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Save failed";
    success.value = null;
  } finally {
    saving.value = false;
  }
}

async function resetOverrides() {
  resetting.value = true;
  error.value = null;
  success.value = null;
  try {
    const data = await resetEcanLab();
    effective.value = data.effective;
    emit("effective", data.effective);
    applyEffectiveToLocal(
      data.effective,
      data.stored.assuranceProgramTemplateId ?? undefined,
    );
    success.value = "Lab overrides cleared — using env defaults.";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Reset failed";
  } finally {
    resetting.value = false;
  }
}

onMounted(refresh);
</script>

<template>
  <Card class="bb-card-titled">
    <template #title>Lab overrides</template>
    <template #subtitle>
      <span class="block text-sm text-muted-color">
        Persists in SQLite <code class="text-xs">ecan_lab_policy</code> (see
        <code class="text-xs">docs/local-ecan-testing.md</code>).
      </span>
    </template>
    <template #content>
      <Message v-if="error" severity="error" class="mb-3">{{ error }}</Message>
      <Message v-if="success" severity="success" class="mb-3" @close="success = null">
        {{ success }}
      </Message>
      <Message
        v-if="!patchable"
        severity="warn"
        :closable="false"
        class="mb-3"
      >
        Read-only: lab PATCH is disabled. Change env vars and restart the API.
      </Message>
      <p v-if="loading" class="text-sm text-muted-color">Loading…</p>
      <div v-else-if="effective" class="flex flex-col gap-4">
        <div class="flex items-start justify-between gap-4">
          <BbFieldHint
            label="ECAN reference"
            hint="Master switch for the ECAN reference path: spawn audit (P4), OWM checkpoints, chat plane manifest, and NCP-E metrics. Off = ordinary chat without ECAN footer or blocking."
          />
          <ToggleSwitch v-model="local.ecanReference" class="shrink-0" />
        </div>
        <div class="flex items-start justify-between gap-4">
          <BbFieldHint
            label="P0 compact compiler"
            hint="Extra P0 JSON compile pass before tools (adds a forward pass). Leave off for token-savings walks (§1.5). Only applies when ECAN reference is on."
          />
          <ToggleSwitch
            v-model="local.compactCompiler"
            class="shrink-0"
            :disabled="!local.ecanReference"
          />
        </div>
        <div class="flex items-start justify-between gap-4">
          <BbFieldHint
            label="Chat prompt debug"
            hint="Writes ECAN vs baseline LLM request JSON under data/ecan-chat-prompt-debug/&lt;tabId&gt;/ each turn. No API restart. Turn off when finished and delete the folder."
          />
          <ToggleSwitch
            v-model="local.chatPromptDebug"
            class="shrink-0"
            :disabled="!local.ecanReference"
          />
        </div>
        <div>
          <BbFieldHint
            label="Tool result offload"
            hint="Hybrid/pointer: large MCP results go to OWM ledger; the model sees a short pointer (needed for §1.5 tool-loop savings). Inline keeps full JSON in the LLM transcript."
          />
          <Select
            v-model="local.toolResultOffload"
            :options="offloadOptions"
            option-label="label"
            option-value="value"
            class="mt-1 w-full"
            :disabled="!local.ecanReference"
          />
        </div>
        <div v-if="local.assuranceProfile === 'high-assurance'">
          <BbFieldHint
            label="HA program template"
            hint="Optional program template from the catalog (by name). Pins high-assurance compile clamp when set; delegation child template still wins if present."
          />
          <Select
            v-model="local.assuranceProgramTemplateId"
            :options="programTemplateOptions"
            option-label="label"
            option-value="value"
            show-clear
            placeholder="Select from catalog"
            class="mt-1 w-full"
            :disabled="!local.ecanReference || !patchable"
          />
          <p class="m-0 mt-1 text-xs text-muted-color">
            <router-link
              :to="{ name: 'ecan-catalog', query: { tab: 'templates' } }"
              class="text-primary"
            >
              Manage program templates
            </router-link>
          </p>
        </div>
        <div>
          <BbFieldHint
            label="Assurance profile"
            hint="Standard / high-assurance: block rogue spawn tool names (zero-spawn); signed delegation_* and catalog MCP still allowed under high-assurance. High-assurance: only HMAC-signed MCP tools, signed program templates, and stricter OWM commit. Baseline: metrics only—no spawn-name blocking."
          />
          <Select
            v-model="local.assuranceProfile"
            :options="assuranceOptions"
            option-label="label"
            option-value="value"
            class="mt-1 w-full"
            :disabled="!local.ecanReference"
          />
        </div>
        <div class="flex items-start justify-between gap-4">
          <BbFieldHint
            label="NCP benchmark mode"
            hint="Enables NCP benchmark arms in chat and eval so you can compare baseline vs orchestrator vs full-history vs full ECAN (tokens, forward passes, energy proxy)."
          />
          <ToggleSwitch v-model="local.ncpBenchmarkMode" class="shrink-0" />
        </div>
        <template v-if="local.ncpBenchmarkMode">
          <div>
            <BbFieldHint
              label="Default chat bench arm"
              hint="Arm sent when benchmark mode is on: A = ECAN off (baseline), B = orchestrator + OWM projection, C = full chat history, ECAN = full reference stack."
            />
            <Select
              v-model="local.defaultNcpBenchArm"
              :options="armOptions"
              option-label="label"
              option-value="value"
              class="mt-1 w-full"
            />
          </div>
          <div class="flex items-start justify-between gap-4">
            <BbFieldHint
              label="Apply arm to every chat turn"
              hint="When on, Chat automatically includes the default bench arm on every message—useful for repeatable arm comparisons without picking the arm each time."
            />
            <ToggleSwitch v-model="local.chatApplyDefaultBenchArm" class="shrink-0" />
          </div>
        </template>
        <div class="flex flex-wrap gap-2">
          <Button
            label="Save ECAN lab"
            :loading="saving"
            :disabled="!patchable"
            @click="save"
          />
          <Button
            label="Reset to env"
            severity="secondary"
            outlined
            :loading="resetting"
            :disabled="!patchable"
            @click="resetOverrides"
          />
        </div>
      </div>
    </template>
  </Card>
</template>