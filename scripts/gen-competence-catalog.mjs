#!/usr/bin/env node
/**
 * Regenerate HMAC signatures in competence-catalog.json (dev key).
 *   node --import tsx scripts/gen-competence-catalog.mjs
 *   node --import tsx scripts/gen-competence-catalog.mjs --sync-db
 */
import { writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = path.join(
  root,
  "apps/api/src/ecan/data/competence-catalog.json",
);
const key = process.env.BB_ECAN_CATALOG_KEY ?? "ecan-reference-catalog-dev";

const { loadEnv } = await import(`file://${root}/apps/api/src/env.ts`);
const env = loadEnv();
const catalogKey = env.BB_ECAN_CATALOG_KEY ?? key;

const {
  expectedMcpSignatureLegacy,
  expectedMcpSignature,
  expectedDatasetSignature,
  expectedProgramTemplateSignature,
} = await import(
  `file://${path.resolve(root, "../ecan/packages/ecan-node/src/competence-catalog-signing.ts")}`
);

const presetIds = {
  fs: "8f14e45f-ceea-467f-a0fc-138e5909910a",
  sqlite: "9f24e55f-ceea-467f-a0fc-138e5909911b",
  fetch: "af34e65f-ceea-467f-a0fc-138e5909912c",
  neural: "b57a3d41-8c2e-4f9a-b1d0-6e7f8a9b0c1d",
  todo: "d68a9e72-3f4b-4c1d-9e2a-1b2c3d4e5f60",
  delegation: "e79b0f83-4c5d-4e2a-b3f1-2c3d4e5f6a7b",
};

/** All seeded companion presets (Time MCP removed — see REMOVED_MCP_SERVER_IDS). */
const SEEDED_MCP_COUNT = Object.keys(presetIds).length;
const FULL_TAB_TOOLS_MAX = SEEDED_MCP_COUNT;
const CHILD_TAB_TOOLS_MAX = SEEDED_MCP_COUNT - 1;

const templates = [
  {
    kind: "program_template",
    competenceId: "bb.program.answer-with-rag.v1",
    name: "Answer with RAG",
    template: {
      version: 1,
      intent: "answer",
      retrieve: { enabled: true, maxK: 12, maxDatasetCount: 8 },
      tools: { enabled: false, maxMcpServerCount: 0 },
      memory: {
        allowedReadKeys: ["session", "checkpoint", "todo", "ledger"],
        allowedWriteKeys: ["checkpoint", "todo", "ledger"],
      },
      compiler: "orchestrator",
    },
  },
  {
    kind: "program_template",
    competenceId: "bb.program.tool-task.v1",
    name: "Tool task",
    template: {
      version: 1,
      intent: "tool_task",
      retrieve: { enabled: false, maxK: 8, maxDatasetCount: 0 },
      tools: {
        enabled: true,
        maxMcpServerCount: FULL_TAB_TOOLS_MAX,
        allowedMcpServerIds: Object.values(presetIds),
      },
      memory: {
        allowedReadKeys: ["session", "checkpoint", "todo", "ledger"],
        allowedWriteKeys: ["checkpoint", "todo", "ledger"],
      },
    },
  },
  {
    kind: "program_template",
    competenceId: "bb.program.mixed-rag-tools.v1",
    name: "RAG + tools",
    template: {
      version: 1,
      intent: "answer",
      retrieve: { enabled: true, maxK: 8, maxDatasetCount: 8 },
      tools: {
        enabled: true,
        maxMcpServerCount: FULL_TAB_TOOLS_MAX,
        allowedMcpServerIds: Object.values(presetIds),
      },
      memory: {
        allowedReadKeys: ["session", "checkpoint", "todo", "ledger"],
        allowedWriteKeys: ["checkpoint", "todo", "ledger"],
      },
    },
  },
  {
    kind: "program_template",
    competenceId: "bb.program.delegate-parent.v1",
    name: "Delegate parent",
    template: {
      version: 1,
      intent: "tool_task",
      retrieve: { enabled: true, maxK: 12, maxDatasetCount: 8 },
      tools: {
        enabled: true,
        maxMcpServerCount: FULL_TAB_TOOLS_MAX,
        allowedMcpServerIds: Object.values(presetIds),
      },
      memory: {
        allowedReadKeys: ["session", "checkpoint", "todo", "ledger"],
        allowedWriteKeys: ["checkpoint", "todo", "ledger"],
      },
    },
  },
  {
    kind: "program_template",
    competenceId: "bb.program.delegate-child.v1",
    name: "Delegate child",
    template: {
      version: 1,
      intent: "tool_task",
      retrieve: { enabled: true, maxK: 8, maxDatasetCount: 4 },
      tools: {
        enabled: true,
        maxMcpServerCount: CHILD_TAB_TOOLS_MAX,
        allowedMcpServerIds: Object.values(presetIds).filter(
          (id) => id !== presetIds.delegation,
        ),
      },
      memory: {
        allowedReadKeys: ["session", "checkpoint", "todo"],
        allowedWriteKeys: ["checkpoint", "todo"],
      },
    },
  },
];

const mcpRows = [
  ["Filesystem (data, read-only)", presetIds.fs, "bb.preset.filesystem.v1"],
  ["SQLite (app database)", presetIds.sqlite, "bb.preset.sqlite.v1"],
  ["Fetch (web URL)", presetIds.fetch, "bb.preset.fetch.v1"],
  ["Neural memory", presetIds.neural, "bb.preset.neural-memory.v1"],
  ["Session todos", presetIds.todo, "bb.preset.todo.v1"],
  ["Session delegation", presetIds.delegation, "bb.preset.delegation.v1"],
].map(([name, mcpServerId, competenceId]) => ({
  kind: "mcp_server",
  mcpServerId,
  name,
  competenceId,
  signature: expectedMcpSignatureLegacy(catalogKey, mcpServerId, competenceId),
}));

const datasetRows = [
  {
    kind: "dataset",
    datasetId: "a1b2c001-0001-4001-8001-000000000001",
    name: "Big Brain guide (sample)",
    competenceId: "bb.dataset.guide.v1",
  },
  {
    kind: "dataset",
    datasetId: "a1b2c002-0002-4002-8002-000000000002",
    name: "Sample library (books)",
    competenceId: "bb.dataset.sample-books.v1",
  },
].map((row) => ({
  ...row,
  signature: expectedDatasetSignature(catalogKey, row),
}));

const templateRows = templates.map((row) => ({
  ...row,
  signature: expectedProgramTemplateSignature(
    catalogKey,
    row.competenceId,
    row.template,
  ),
}));

const catalog = {
  version: 2,
  entries: [...mcpRows, ...datasetRows, ...templateRows],
};

writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
console.log("Wrote", catalogPath, "entries", catalog.entries.length);

if (process.argv.includes("--sync-db")) {
  const { initDb } = await import(`file://${root}/apps/api/src/db/init.ts`);
  const { writeCompetenceCatalogToDb } = await import(
    `file://${root}/apps/api/src/ecan/competence-catalog-db.ts`
  );
  const dataDir = env.DATA_DIR ?? path.join(root, "data");
  initDb(dataDir);
  writeCompetenceCatalogToDb(catalog);
  console.log("Synced ecan_competence_catalog in", dataDir);
}