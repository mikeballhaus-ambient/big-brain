<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  suggestProgramTemplateCompetenceId,
  type CompetenceProgramTemplate,
  type ProgramTemplateUpsertBody,
} from "@big-brain/shared";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import InputNumber from "primevue/inputnumber";
import Select from "primevue/select";
import ToggleSwitch from "primevue/toggleswitch";
import Button from "primevue/button";
import BbFieldHint from "@/components/BbFieldHint.vue";
import { upsertProgramTemplate } from "@/api/ecan";

const props = defineProps<{
  mode: "create" | "edit";
  initial?: ProgramTemplateUpsertBody | null;
  /** Existing template ids — used to preview a unique id on create. */
  existingTemplateIds?: string[];
}>();

const visible = defineModel<boolean>("visible", { required: true });

const emit = defineEmits<{
  saved: [];
}>();

const saving = ref(false);
const error = ref<string | null>(null);

const editCompetenceId = ref("");
const name = ref("");
const intent = ref<CompetenceProgramTemplate["intent"]>("tool_task");
const retrieveEnabled = ref(true);
const retrieveMaxK = ref(8);
const retrieveMaxDatasets = ref(4);
const toolsEnabled = ref(true);
const toolsMaxMcp = ref(5);
const compiler = ref<"orchestrator" | "p0" | undefined>("orchestrator");

const intentOptions = [
  { label: "Answer", value: "answer" },
  { label: "Tool task", value: "tool_task" },
  { label: "How to", value: "how_to" },
  { label: "Clarify", value: "clarify" },
];

const compilerOptions = [
  { label: "(default)", value: undefined },
  { label: "Orchestrator", value: "orchestrator" },
  { label: "P0", value: "p0" },
];

const previewId = computed(() => {
  if (props.mode === "edit") return editCompetenceId.value;
  if (!name.value.trim()) return "—";
  return suggestProgramTemplateCompetenceId(
    name.value,
    props.existingTemplateIds ?? [],
  );
});

watch(visible, (open) => {
    if (!open) return;
    error.value = null;
    const i = props.initial;
    if (i) {
      editCompetenceId.value = i.competenceId ?? "";
      name.value = i.name;
      intent.value = i.template.intent;
      retrieveEnabled.value = i.template.retrieve.enabled;
      retrieveMaxK.value = i.template.retrieve.maxK;
      retrieveMaxDatasets.value = i.template.retrieve.maxDatasetCount;
      toolsEnabled.value = i.template.tools.enabled;
      toolsMaxMcp.value = i.template.tools.maxMcpServerCount;
      compiler.value = i.template.compiler;
    } else {
      editCompetenceId.value = "";
      name.value = "";
      intent.value = "tool_task";
      retrieveEnabled.value = true;
      retrieveMaxK.value = 8;
      retrieveMaxDatasets.value = 4;
      toolsEnabled.value = true;
      toolsMaxMcp.value = 5;
      compiler.value = "orchestrator";
    }
  },
);

function buildBody(): ProgramTemplateUpsertBody {
  const template: CompetenceProgramTemplate = {
    version: 1,
    intent: intent.value,
    retrieve: {
      enabled: retrieveEnabled.value,
      maxK: retrieveMaxK.value,
      maxDatasetCount: retrieveMaxDatasets.value,
    },
    tools: {
      enabled: toolsEnabled.value,
      maxMcpServerCount: toolsMaxMcp.value,
    },
    memory: {
      allowedReadKeys: ["session", "checkpoint", "todo", "ledger"],
      allowedWriteKeys: ["checkpoint", "todo", "ledger"],
    },
    ...(compiler.value ? { compiler: compiler.value } : {}),
  };
  const body: ProgramTemplateUpsertBody = {
    name: name.value.trim(),
    template,
  };
  if (props.mode === "edit" && editCompetenceId.value.trim()) {
    body.competenceId = editCompetenceId.value.trim();
  }
  return body;
}

async function save() {
  if (!name.value.trim()) {
    error.value = "Enter a display name.";
    return;
  }
  saving.value = true;
  error.value = null;
  try {
    await upsertProgramTemplate(buildBody(), props.mode === "edit");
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
    :header="mode === 'create' ? 'New program template' : 'Edit program template'"
  >
    <p v-if="error" class="mb-2 text-sm text-red-600">{{ error }}</p>
    <form class="flex flex-col gap-3" @submit.prevent="save">
      <label class="text-sm">
        <span class="text-muted-color">Display name</span>
        <InputText v-model="name" class="mt-1 w-full" autofocus />
      </label>
      <p class="m-0 text-xs text-muted-color">
        Catalog reference (assigned automatically):
        <span class="font-mono text-color">{{ previewId }}</span>
      </p>
      <label class="text-sm">
        <span class="text-muted-color">Intent</span>
        <Select
          v-model="intent"
          :options="intentOptions"
          option-label="label"
          option-value="value"
          class="mt-1 w-full"
        />
      </label>
      <div class="flex items-center justify-between gap-2">
        <span class="text-sm text-muted-color">Retrieve enabled</span>
        <ToggleSwitch v-model="retrieveEnabled" />
      </div>
      <div v-if="retrieveEnabled" class="grid grid-cols-2 gap-3">
        <div>
          <BbFieldHint
            label="Max RAG chunks (k)"
            hint="Upper bound on retrieve.k — how many vector hits the compiled program may request per turn."
          />
          <InputNumber
            id="tpl-retrieve-max-k"
            v-model="retrieveMaxK"
            :min="1"
            :max="50"
            class="mt-1 w-full"
            input-class="w-full"
          />
        </div>
        <div>
          <BbFieldHint
            label="Max datasets"
            hint="Cap on dataset IDs in one retrieve pass (high-assurance audit)."
          />
          <InputNumber
            id="tpl-retrieve-max-datasets"
            v-model="retrieveMaxDatasets"
            :min="0"
            :max="32"
            class="mt-1 w-full"
            input-class="w-full"
          />
        </div>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-sm text-muted-color">Tools enabled</span>
        <ToggleSwitch v-model="toolsEnabled" />
      </div>
      <div v-if="toolsEnabled">
        <BbFieldHint
          label="Max MCP servers"
          hint="Maximum MCP servers allowed in program.tools for this template (matches ≤N in the list view)."
        />
        <InputNumber
          id="tpl-tools-max-mcp"
          v-model="toolsMaxMcp"
          :min="0"
          :max="32"
          class="mt-1 w-full"
          input-class="w-full"
        />
      </div>
      <label class="text-sm">
        <span class="text-muted-color">Compiler</span>
        <Select
          v-model="compiler"
          :options="compilerOptions"
          option-label="label"
          option-value="value"
          class="mt-1 w-full"
        />
      </label>
      <div class="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          label="Cancel"
          severity="secondary"
          text
          @click="visible = false"
        />
        <Button type="submit" label="Save to catalog" :loading="saving" />
      </div>
    </form>
  </Dialog>
</template>