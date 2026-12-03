<script setup lang="ts">
import { onMounted, ref } from "vue";
import { faPlus, faTrash } from "@fortawesome/free-solid-svg-icons";
import type { McpServerConfig, McpServerTestResult } from "@big-brain/shared";
import type { McpImportResult, McpTransport } from "@big-brain/shared";
import Button from "primevue/button";
import Card from "primevue/card";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressSpinner from "primevue/progressspinner";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { RECOMMENDED_MCP_SERVER_SEEDS } from "@big-brain/shared";
import {
  createMcpServer,
  deleteMcpServer,
  ensureDefaultMcpServers,
  fetchMcpServers,
  importMcpServers,
  patchMcpServer,
  testMcpServer,
} from "@/api/mcp-servers";

const servers = ref<McpServerConfig[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const showEditor = ref(false);
const editingId = ref<string | null>(null);
const saving = ref(false);
const testBusyId = ref<string | null>(null);
const testResult = ref<McpServerTestResult | null>(null);

const formName = ref("");
const formEnabled = ref(true);
const formCommand = ref("npx");
const formArgs = ref("-y,@modelcontextprotocol/server-everything");
const formCwd = ref("");
const formTransport = ref<McpTransport>("stdio");
const formUrl = ref("");
const formHeaders = ref("");
const showImport = ref(false);
const importJson = ref("");
const importBusy = ref(false);
const importResult = ref<McpImportResult | null>(null);
const ensureBusy = ref(false);
const ensureAdded = ref<string[] | null>(null);

const transportOptions = [
  { label: "Stdio (local command)", value: "stdio" as const },
  { label: "HTTP (remote URL)", value: "http" as const },
];

function parseArgsLine(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatArgs(args: string[] | undefined): string {
  return (args ?? []).join(",");
}

function openCreate() {
  editingId.value = null;
  formName.value = "";
  formEnabled.value = true;
  formCommand.value = "uvx";
  formArgs.value = "";
  formCwd.value = "";
  formTransport.value = "stdio";
  formUrl.value = "";
  formHeaders.value = "";
  testResult.value = null;
  showEditor.value = true;
}

function openEdit(server: McpServerConfig) {
  editingId.value = server.id;
  formName.value = server.name;
  formEnabled.value = server.enabled;
  formTransport.value = server.transport;
  formCommand.value = server.command ?? "";
  formArgs.value = formatArgs(server.args);
  formCwd.value = server.cwd ?? "";
  formUrl.value = server.url ?? "";
  formHeaders.value = (server.headers ?? [])
    .map((h) => `${h.name}: ${h.value}`)
    .join("\n");
  testResult.value = null;
  showEditor.value = true;
}

function parseHeadersBlock(raw: string): { name: string; value: string }[] {
  const headers: { name: string; value: string }[] = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const i = t.indexOf(":");
    if (i <= 0) continue;
    headers.push({
      name: t.slice(0, i).trim(),
      value: t.slice(i + 1).trim(),
    });
  }
  return headers;
}

async function refresh() {
  loading.value = true;
  error.value = null;
  try {
    servers.value = await fetchMcpServers();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Failed to load MCP servers";
  } finally {
    loading.value = false;
  }
}

async function save() {
  const name = formName.value.trim();
  if (!name) {
    error.value = "Name is required";
    return;
  }
  saving.value = true;
  error.value = null;
  const transport = formTransport.value;
  const payload =
    transport === "http"
      ? {
          name,
          enabled: formEnabled.value,
          transport: "http" as const,
          url: formUrl.value.trim(),
          ...(formHeaders.value.trim()
            ? { headers: parseHeadersBlock(formHeaders.value) }
            : {}),
        }
      : {
          name,
          enabled: formEnabled.value,
          transport: "stdio" as const,
          command: formCommand.value.trim(),
          args: parseArgsLine(formArgs.value),
          ...(formCwd.value.trim() ? { cwd: formCwd.value.trim() } : {}),
        };
  if (transport === "stdio" && !payload.command) {
    error.value = "Command is required for stdio";
    saving.value = false;
    return;
  }
  if (transport === "http" && !payload.url) {
    error.value = "URL is required for HTTP";
    saving.value = false;
    return;
  }
  try {
    if (editingId.value) {
      await patchMcpServer(editingId.value, payload);
    } else {
      await createMcpServer(payload);
    }
    showEditor.value = false;
    await refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Save failed";
  } finally {
    saving.value = false;
  }
}

async function onDelete(server: McpServerConfig, event: Event) {
  event.stopPropagation();
  if (!confirm(`Delete MCP server "${server.name}"?`)) return;
  error.value = null;
  try {
    await deleteMcpServer(server.id);
    await refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Delete failed";
  }
}

async function onTest(server: McpServerConfig, event: Event) {
  event.stopPropagation();
  testBusyId.value = server.id;
  testResult.value = null;
  error.value = null;
  try {
    testResult.value = await testMcpServer(server.id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Test failed";
  } finally {
    testBusyId.value = null;
  }
}

async function setEnabled(server: McpServerConfig, enabled: boolean) {
  if (enabled === server.enabled) return;
  error.value = null;
  try {
    await patchMcpServer(server.id, { enabled });
    await refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Update failed";
  }
}

async function runEnsureDefaults() {
  ensureBusy.value = true;
  error.value = null;
  ensureAdded.value = null;
  try {
    const { added } = await ensureDefaultMcpServers();
    ensureAdded.value = added;
    await refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Could not add recommended servers";
  } finally {
    ensureBusy.value = false;
  }
}

async function runImport() {
  importBusy.value = true;
  error.value = null;
  importResult.value = null;
  try {
    importResult.value = await importMcpServers(importJson.value);
    showImport.value = false;
    importJson.value = "";
    await refresh();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Import failed";
  } finally {
    importBusy.value = false;
  }
}

onMounted(() => {
  void refresh();
});
</script>

<template>
  <div class="w-full max-w-2xl space-y-4 text-left">
    <p class="m-0 text-sm text-muted-color">
      Connect Model Context Protocol servers the agent can use in chat.
      Stdio servers run where the API runs — only add commands you trust.
    </p>
    <div class="flex flex-wrap justify-start gap-2 pt-2">
      <Button label="Add MCP server" @click="openCreate">
        <template #icon>
          <FaIcon :icon="faPlus" />
        </template>
      </Button>
      <Button label="Import JSON" severity="secondary" @click="showImport = true" />
      <Button
        label="Add recommended"
        severity="secondary"
        :loading="ensureBusy"
        @click="runEnsureDefaults"
      />
    </div>

    <Message
      v-if="ensureAdded && ensureAdded.length"
      severity="success"
      :closable="true"
      class="w-full"
      @close="ensureAdded = null"
    >
      Added: {{ ensureAdded.join(", ") }}
    </Message>
    <Message
      v-else-if="ensureAdded"
      severity="info"
      :closable="true"
      class="w-full"
      @close="ensureAdded = null"
    >
      Recommended presets are already in your list.
    </Message>

    <Card class="border border-surface shadow-none">
      <template #title>Recommended for Big Brain</template>
      <template #content>
        <ul class="m-0 list-disc space-y-2 pl-5 text-sm text-muted-color">
          <li v-for="preset in RECOMMENDED_MCP_SERVER_SEEDS" :key="preset.id">
            <span class="font-medium text-color">{{ preset.name }}</span>
            <span v-if="preset.blurb"> — {{ preset.blurb }}</span>
          </li>
        </ul>
      </template>
    </Card>

    <Message
      v-if="importResult"
      severity="info"
      :closable="true"
      class="w-full"
      @close="importResult = null"
    >
      Imported {{ importResult.created.length }} server(s)
      <span v-if="importResult.skipped.length">
        — skipped {{ importResult.skipped.length }}
      </span>
    </Message>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

    <Message
      v-if="testResult"
      :severity="testResult.ok ? 'success' : 'warn'"
      :closable="true"
      class="w-full"
      @close="testResult = null"
    >
      <template v-if="testResult.ok">
        Connected — {{ testResult.toolCount ?? 0 }} tool(s)
        <span v-if="testResult.durationMs != null" class="text-muted-color">
          ({{ testResult.durationMs }} ms)
        </span>
        <ul
          v-if="testResult.tools?.length"
          class="m-0 mt-2 list-disc pl-5 text-sm"
        >
          <li v-for="tool in testResult.tools" :key="tool.name">
            <span class="font-medium">{{ tool.name }}</span>
            <span v-if="tool.description" class="text-muted-color">
              — {{ tool.description }}
            </span>
          </li>
        </ul>
      </template>
      <template v-else>
        {{ testResult.error ?? "Connection failed" }}
      </template>
    </Message>

    <div v-if="loading" class="flex justify-center py-12" aria-busy="true">
      <ProgressSpinner />
    </div>

    <Card
      v-else-if="servers.length === 0"
      class="border border-dashed border-surface shadow-none"
    >
      <template #title>No MCP servers</template>
      <template #content>
        <p class="m-0 text-sm text-muted-color">
          Click Add recommended for read-only data filesystem, app SQLite, web fetch, session todos, delegation, and neural memory.
        </p>
      </template>
    </Card>

    <ul v-else class="m-0 list-none space-y-2 p-0">
      <li v-for="server in servers" :key="server.id">
        <Card
          class="cursor-pointer shadow-none dark:border dark:border-surface-700"
          @click="openEdit(server)"
        >
          <template #content>
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-medium leading-snug text-color">{{ server.name }}</span>
                  <Tag
                    :value="server.enabled ? 'Enabled' : 'Disabled'"
                    :severity="server.enabled ? 'success' : 'secondary'"
                    class="!py-0.5"
                  />
                  <Tag :value="server.transport" severity="info" class="!py-0.5" />
                </div>
                <p class="m-0 mt-1.5 truncate font-mono text-xs leading-snug text-muted-color">
                  <template v-if="server.transport === 'http'">{{ server.url }}</template>
                  <template v-else>{{ server.command }} {{ (server.args ?? []).join(" ") }}</template>
                </p>
              </div>
              <div
                class="flex shrink-0 items-center gap-2"
                @click.stop
              >
                <Button
                  label="Test"
                  severity="secondary"
                  size="small"
                  class="!py-1.5"
                  :loading="testBusyId === server.id"
                  @click="onTest(server, $event)"
                />
                <div class="flex h-9 items-center">
                  <ToggleSwitch
                    :model-value="server.enabled"
                    @update:model-value="setEnabled(server, $event)"
                  />
                </div>
                <Button
                  severity="danger"
                  text
                  rounded
                  size="small"
                  class="!size-9 !p-0"
                  aria-label="Delete"
                  @click="onDelete(server, $event)"
                >
                  <template #icon>
                    <FaIcon :icon="faTrash" />
                  </template>
                </Button>
              </div>
            </div>
          </template>
        </Card>
      </li>
    </ul>

    <Dialog
      v-model:visible="showEditor"
      :header="editingId ? 'Edit MCP server' : 'Add MCP server'"
      modal
      class="w-full max-w-lg"
    >
      <div class="flex flex-col gap-3 text-sm">
        <div>
          <label class="mb-1 block font-medium text-color" for="mcp-name">Name</label>
          <InputText id="mcp-name" v-model="formName" class="w-full" placeholder="My tools" />
        </div>
        <div class="flex items-center justify-between gap-2">
          <label for="mcp-enabled">Enabled</label>
          <ToggleSwitch id="mcp-enabled" v-model="formEnabled" />
        </div>
        <div>
          <label class="mb-1 block font-medium text-color" for="mcp-transport">Transport</label>
          <Select
            id="mcp-transport"
            v-model="formTransport"
            :options="transportOptions"
            option-label="label"
            option-value="value"
            class="w-full"
          />
        </div>
        <template v-if="formTransport === 'http'">
          <div>
            <label class="mb-1 block font-medium text-color" for="mcp-url">URL</label>
            <InputText
              id="mcp-url"
              v-model="formUrl"
              class="w-full font-mono text-sm"
              placeholder="https://example.com/mcp"
            />
          </div>
          <div>
            <label class="mb-1 block font-medium text-color" for="mcp-headers">
              Headers <span class="font-normal text-muted-color">(optional, one per line)</span>
            </label>
            <Textarea
              id="mcp-headers"
              v-model="formHeaders"
              class="w-full font-mono text-sm"
              rows="3"
              placeholder="Authorization: Bearer …"
            />
          </div>
        </template>
        <template v-else>
        <div>
          <label class="mb-1 block font-medium text-color" for="mcp-cmd">Command</label>
          <InputText
            id="mcp-cmd"
            v-model="formCommand"
            class="w-full font-mono text-sm"
            placeholder="uvx"
          />
        </div>
        <div>
          <label class="mb-1 block font-medium text-color" for="mcp-args">
            Args <span class="font-normal text-muted-color">(comma-separated)</span>
          </label>
          <InputText
            id="mcp-args"
            v-model="formArgs"
            class="w-full font-mono text-sm"
            placeholder="mcp-server-fetch"
          />
        </div>
        <div>
          <label class="mb-1 block font-medium text-color" for="mcp-cwd">
            Working directory <span class="font-normal text-muted-color">(optional)</span>
          </label>
          <InputText id="mcp-cwd" v-model="formCwd" class="w-full font-mono text-sm" />
        </div>
        </template>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="showEditor = false" />
        <Button label="Save" :loading="saving" @click="save" />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="showImport"
      header="Import MCP JSON"
      modal
      class="w-full max-w-lg"
    >
      <p class="mt-0 text-sm text-muted-color">
        Paste a Cursor <code class="text-xs">mcp.json</code> fragment or
        <code class="text-xs">{ "mcpServers": { … } }</code>. HTTPS URLs use the same SSRF rules as URL ingest.
      </p>
      <Textarea
        v-model="importJson"
        class="w-full font-mono text-sm"
        rows="10"
        placeholder='{ "mcpServers": { "fetch": { "command": "uvx", "args": ["mcp-server-fetch"] } } }'
      />
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="showImport = false" />
        <Button label="Import" :loading="importBusy" :disabled="!importJson.trim()" @click="runImport" />
      </template>
    </Dialog>
  </div>
</template>