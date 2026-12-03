<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { SubAgentPolicy } from "@big-brain/shared";
import { DEFAULT_SUB_AGENT_POLICY } from "@big-brain/shared";
import Card from "primevue/card";
import InputNumber from "primevue/inputnumber";
import ToggleSwitch from "primevue/toggleswitch";
import Select from "primevue/select";
import MultiSelect from "primevue/multiselect";
import Button from "primevue/button";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import BbFieldHint from "@/components/BbFieldHint.vue";
import {
  fetchCompetenceCatalog,
  fetchEcanLab,
  patchEcanLab,
  programTemplateSelectOptions,
} from "@/api/ecan";
import type { EcanEffectiveConfig } from "@big-brain/shared";

const emit = defineEmits<{
  effective: [EcanEffectiveConfig];
}>();

const local = ref<SubAgentPolicy>({ ...DEFAULT_SUB_AGENT_POLICY });
const loading = ref(false);
const saving = ref(false);
const error = ref<string | null>(null);
const success = ref<string | null>(null);
const policyFromApi = ref<SubAgentPolicy | null>(null);
const templateOptions = ref<Array<{ label: string; value: string }>>([]);

const gateOptions = [
  { label: "Off", value: "off" },
  { label: "Standard", value: "standard" },
  { label: "Strict", value: "strict" },
];

const allowedTemplateIds = ref<string[]>([]);

const defaultTemplateOptions = computed(() => {
  if (!allowedTemplateIds.value.length) return templateOptions.value;
  const allowed = new Set(allowedTemplateIds.value);
  return templateOptions.value.filter((o) => allowed.has(o.value));
});

const blockedBriefText = computed({
  get: () => (local.value.blockedBriefPatterns ?? []).join("\n"),
  set: (raw: string) => {
    const patterns = raw
      .split(/\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 32);
    local.value.blockedBriefPatterns =
      patterns.length > 0 ? patterns : undefined;
  },
});

async function fetchEffectivePolicy() {
  const res = await fetch("/api/v1/sessions/delegations/policy");
  if (res.ok) {
    const data = (await res.json()) as { policy: SubAgentPolicy };
    policyFromApi.value = data.policy;
  }
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const [lab, catalog] = await Promise.all([
      fetchEcanLab(),
      fetchCompetenceCatalog(),
    ]);
    if (!lab) {
      error.value = "ECAN lab is turned off on the server. Enable it in deployment settings, then refresh.";
      return;
    }
    local.value = {
      ...DEFAULT_SUB_AGENT_POLICY,
      ...lab.stored.subAgentPolicy,
    };
    allowedTemplateIds.value = local.value.allowedChildTemplateIds ?? [];
    templateOptions.value = programTemplateSelectOptions(catalog);
    await fetchEffectivePolicy();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load";
  } finally {
    loading.value = false;
  }
}

async function save() {
  saving.value = true;
  error.value = null;
  success.value = null;
  try {
    if (
      local.value.requireChildProgramTemplate &&
      allowedTemplateIds.value.length === 0
    ) {
      error.value =
        "Select at least one allowed child template from the catalog (or turn off require template).";
      return;
    }
    const defaultId = local.value.defaultChildProgramTemplateId;
    if (
      allowedTemplateIds.value.length > 0 &&
      !allowedTemplateIds.value.includes(defaultId)
    ) {
      local.value.defaultChildProgramTemplateId =
        allowedTemplateIds.value[0] ?? defaultId;
    }
    const patch = await patchEcanLab({
      subAgentPolicy: {
        ...local.value,
        allowedChildTemplateIds:
          allowedTemplateIds.value.length > 0
            ? allowedTemplateIds.value
            : undefined,
      },
    });
    emit("effective", patch.effective);
    await fetchEffectivePolicy();
    success.value = "Sub-agent policy saved.";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Save failed";
    success.value = null;
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void load();
});
</script>

<template>
  <Card class="bb-card-titled">
    <template #title>Sub-agent policy</template>
    <template #subtitle>
      Delegation controls — child templates must exist in
      <router-link
        :to="{ name: 'ecan-catalog', query: { tab: 'templates' } }"
        class="text-primary"
      >
        ECAN lab → Catalog → Program templates
      </router-link>
      (SQLite). Choose templates by name below — no typing catalog references.
    </template>
    <template #content>
      <Message v-if="error" severity="error" class="mb-3">{{ error }}</Message>
      <Message
        v-if="success"
        severity="success"
        class="mb-3"
        @close="success = null"
      >
        {{ success }}
      </Message>
      <p v-if="loading" class="m-0 text-sm text-muted-color">Loading…</p>
      <div v-else class="flex flex-col gap-4">
        <div class="flex items-start justify-between gap-4">
          <BbFieldHint
            label="Gate enabled"
            hint="When on, every delegation_request_tab is audited before a child tab is created."
          />
          <ToggleSwitch v-model="local.gateEnabled" class="shrink-0" />
        </div>
        <div>
          <BbFieldHint
            label="Task brief scan"
            hint="Static patterns that indicate instruction smuggling in taskBrief."
          />
          <Select
            v-model="local.briefGateLevel"
            :options="gateOptions"
            option-label="label"
            option-value="value"
            class="mt-1 w-full"
            :disabled="!local.gateEnabled"
          />
        </div>
        <div>
          <BbFieldHint
            label="Blocked brief patterns (optional)"
            hint="One regex per line. Invalid regex lines are ignored at runtime. Use for extra smuggling patterns beyond the built-in scan."
          />
          <Textarea
            v-model="blockedBriefText"
            class="mt-1 w-full font-mono text-sm"
            rows="4"
            :disabled="!local.gateEnabled"
            placeholder="e.g. ignore previous instructions"
          />
        </div>
        <div class="flex items-start justify-between gap-4">
          <BbFieldHint
            label="Require child program template"
            hint="Forces a catalog child template on each delegation."
          />
          <ToggleSwitch v-model="local.requireChildProgramTemplate" class="shrink-0" />
        </div>
        <div>
          <BbFieldHint
            label="Allowed child templates"
            hint="From catalog only. Empty = any signed template permitted by assurance (not recommended in HA)."
          />
          <MultiSelect
            v-model="allowedTemplateIds"
            :options="templateOptions"
            option-label="label"
            option-value="value"
            filter
            placeholder="Select from catalog"
            class="mt-1 w-full"
            display="chip"
          />
        </div>
        <div>
          <BbFieldHint
            label="Default child template"
            hint="Used when the agent omits childProgramTemplateId and require template is on."
          />
          <Select
            v-model="local.defaultChildProgramTemplateId"
            :options="defaultTemplateOptions"
            option-label="label"
            option-value="value"
            class="mt-1 w-full"
            placeholder="Select default"
          />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <BbFieldHint
              label="Max child turns cap"
              hint="0 = no policy cap (request still ≤10)."
            />
            <InputNumber
              v-model="local.maxChildTurnsCap"
              class="mt-1 w-full"
              :min="0"
              :max="10"
              show-buttons
            />
          </div>
          <div>
            <BbFieldHint
              label="Max active delegations / parent tab"
              hint="0 = unlimited."
            />
            <InputNumber
              v-model="local.maxActiveDelegationsPerParent"
              class="mt-1 w-full"
              :min="0"
              :max="50"
              show-buttons
            />
          </div>
        </div>
        <div class="flex items-start justify-between gap-4">
          <BbFieldHint
            label="Require todo title in brief"
            hint="When todoId is set, taskBrief must contain the todo title."
          />
          <ToggleSwitch v-model="local.requireTodoTitleMatch" class="shrink-0" />
        </div>
        <p
          v-if="policyFromApi"
          class="m-0 text-xs text-muted-color"
        >
          Effective now (incl. HA overlay): gate
          {{ policyFromApi.gateEnabled ? "on" : "off" }},
          brief {{ policyFromApi.briefGateLevel }},
          require template {{ policyFromApi.requireChildProgramTemplate }}.
        </p>
        <Button label="Save sub-agent policy" :loading="saving" @click="save" />
      </div>
    </template>
  </Card>
</template>