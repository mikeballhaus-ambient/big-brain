<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  suggestMcpCompetenceId,
  type McpCatalogUpsertBody,
} from "@big-brain/shared";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import Button from "primevue/button";
import { fetchMcpServers } from "@/api/mcp-servers";
import { upsertMcpCatalogRow } from "@/api/ecan";
import type { McpServerConfig } from "@big-brain/shared";

export type McpCatalogDialogInitial = McpCatalogUpsertBody & {
  competenceId: string;
};

const props = defineProps<{
  mode: "create" | "edit";
  initial?: McpCatalogDialogInitial | null;
  /** competenceIds already in catalog */
  existingCompetenceIds?: string[];
  /** mcp server ids already signed */
  catalogedMcpServerIds?: string[];
  /** Pre-select Companion server when opening create from Unregistered list */
  presetMcpServerId?: string | null;
}>();

const visible = defineModel<boolean>("visible", { required: true });

const emit = defineEmits<{ saved: [] }>();

const saving = ref(false);
const error = ref<string | null>(null);
const loadingServers = ref(false);
const servers = ref<McpServerConfig[]>([]);

const editCompetenceId = ref("");
const name = ref("");
const mcpServerId = ref<string | null>(null);
const linkedServerLabel = ref("");

const serverOptions = computed(() => {
  const used = new Set(props.catalogedMcpServerIds ?? []);
  return servers.value
    .filter((s) => props.mode === "edit" || !used.has(s.id))
    .map((s) => ({ label: s.name, value: s.id }));
});

const previewId = computed(() => {
  if (props.mode === "edit") return editCompetenceId.value;
  if (!name.value.trim()) return "—";
  return suggestMcpCompetenceId(
    name.value,
    props.existingCompetenceIds ?? [],
  );
});

watch(visible, async (open) => {
  if (!open) return;
  error.value = null;
  loadingServers.value = true;
  try {
    servers.value = await fetchMcpServers();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not load MCP servers";
  } finally {
    loadingServers.value = false;
  }
  const i = props.initial;
  if (i) {
    editCompetenceId.value = i.competenceId;
    name.value = i.name;
    mcpServerId.value = i.mcpServerId;
    const srv = servers.value.find((s) => s.id === i.mcpServerId);
    linkedServerLabel.value = srv?.name ?? "Linked MCP server";
  } else {
    editCompetenceId.value = "";
    name.value = "";
    mcpServerId.value = null;
    linkedServerLabel.value = "";
    if (props.presetMcpServerId) {
      mcpServerId.value = props.presetMcpServerId;
      const srv = servers.value.find((s) => s.id === props.presetMcpServerId);
      if (srv) name.value = srv.name;
    }
  }
});

watch(mcpServerId, (id) => {
  if (props.mode !== "create" || !id) return;
  const srv = servers.value.find((s) => s.id === id);
  if (srv && !name.value.trim()) name.value = srv.name;
});

async function save() {
  if (!name.value.trim()) {
    error.value = "Enter a catalog display name.";
    return;
  }
  if (props.mode === "create" && !mcpServerId.value) {
    error.value = "Select an MCP server from Companion.";
    return;
  }
  saving.value = true;
  error.value = null;
  try {
    const body: McpCatalogUpsertBody = {
      name: name.value.trim(),
      mcpServerId: mcpServerId.value ?? props.initial!.mcpServerId,
    };
    await upsertMcpCatalogRow(
      body,
      props.mode === "edit",
      editCompetenceId.value || undefined,
    );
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
    :header="mode === 'create' ? 'Add MCP competence' : 'Edit MCP competence'"
  >
    <p v-if="error" class="mb-2 text-sm text-red-600">{{ error }}</p>
    <p v-if="loadingServers" class="m-0 text-sm text-muted-color">Loading MCP servers…</p>
    <form v-else class="flex flex-col gap-3" @submit.prevent="save">
      <div v-if="mode === 'create'">
        <label class="text-sm">
          <span class="text-muted-color">MCP server (Companion)</span>
          <Select
            v-model="mcpServerId"
            :options="serverOptions"
            option-label="label"
            option-value="value"
            class="mt-1 w-full"
            filter
            placeholder="Select server"
          />
        </label>
        <p v-if="serverOptions.length === 0" class="mt-1 text-xs text-muted-color">
          Add servers under <strong>MCP servers</strong> first, or all already have competences.
        </p>
      </div>
      <p v-else class="m-0 text-sm text-muted-color">
        Linked server: <strong>{{ linkedServerLabel }}</strong>
      </p>
      <label class="text-sm">
        <span class="text-muted-color">Competence label</span>
        <InputText v-model="name" class="mt-1 w-full" />
      </label>
      <p class="m-0 text-xs text-muted-color">
        Signed reference (automatic):
        <span class="font-mono text-color">{{ previewId }}</span>
      </p>
      <div class="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          label="Cancel"
          severity="secondary"
          text
          @click="visible = false"
        />
        <Button type="submit" label="Save competence" :loading="saving" />
      </div>
    </form>
  </Dialog>
</template>