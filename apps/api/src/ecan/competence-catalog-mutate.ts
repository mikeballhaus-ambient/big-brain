import type {
  CompetenceProgramTemplate,
  EcanCompetenceCatalog,
  ProgramTemplateCatalogEntry,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import {
  expectedDatasetSignature,
  expectedMcpSignature,
  expectedProgramTemplateSignature,
} from "./competence-catalog-signing.js";
import {
  readCompetenceCatalogFromDb,
  writeCompetenceCatalogToDb,
} from "./competence-catalog-db.js";
import {
  invalidateCompetenceCatalogCache,
  loadEcanCompetenceCatalog,
} from "./competence-catalog.js";

/** Keep maxMcpServerCount aligned with explicit allowlists (UI derives max from selection). */
function normalizeProgramTemplateTools(
  template: CompetenceProgramTemplate,
): CompetenceProgramTemplate {
  if (!template.tools.enabled) {
    return {
      ...template,
      tools: { enabled: false, maxMcpServerCount: 0 },
    };
  }
  const ids = template.tools.allowedMcpServerIds;
  if (ids?.length) {
    return {
      ...template,
      tools: {
        enabled: true,
        maxMcpServerCount: ids.length,
        allowedMcpServerIds: ids,
      },
    };
  }
  return template;
}

function signProgramTemplate(
  env: Env,
  competenceId: string,
  name: string,
  template: CompetenceProgramTemplate,
): ProgramTemplateCatalogEntry {
  const signature = expectedProgramTemplateSignature(
    env.BB_ECAN_CATALOG_KEY,
    competenceId,
    template,
  );
  return {
    kind: "program_template",
    competenceId,
    name,
    template,
    signature,
  };
}

function writeCatalog(entries: EcanCompetenceCatalog["entries"]): EcanCompetenceCatalog {
  const catalog: EcanCompetenceCatalog = { version: 2, entries };
  writeCompetenceCatalogToDb(catalog);
  invalidateCompetenceCatalogCache();
  return loadEcanCompetenceCatalog();
}

export function upsertProgramTemplateCatalogEntry(
  env: Env,
  input: {
    competenceId: string;
    name: string;
    template: CompetenceProgramTemplate;
  },
): ProgramTemplateCatalogEntry {
  const catalog = readCompetenceCatalogFromDb();
  const signed = signProgramTemplate(
    env,
    input.competenceId,
    input.name,
    normalizeProgramTemplateTools(input.template),
  );
  const rest = catalog.entries.filter(
    (e) =>
      !(e.kind === "program_template" && e.competenceId === input.competenceId),
  );
  writeCatalog([...rest, signed]);
  return signed;
}

export function deleteProgramTemplateCatalogEntry(
  env: Env,
  competenceId: string,
): { deleted: boolean; reason?: string } {
  const catalog = readCompetenceCatalogFromDb();
  const exists = catalog.entries.some(
    (e) => e.kind === "program_template" && e.competenceId === competenceId,
  );
  if (!exists) {
    return { deleted: false, reason: "Template not found" };
  }
  const next = catalog.entries.filter(
    (e) =>
      !(e.kind === "program_template" && e.competenceId === competenceId),
  );
  writeCatalog(next);
  void env;
  return { deleted: true };
}

export function listProgramTemplateIds(): string[] {
  return loadEcanCompetenceCatalog()
    .entries.filter((e) => e.kind === "program_template")
    .map((e) => e.competenceId);
}

function allCompetenceIds(entries: EcanCompetenceCatalog["entries"]): string[] {
  return entries.map((e) => e.competenceId);
}

export function upsertMcpCatalogEntry(
  env: Env,
  input: {
    competenceId: string;
    name: string;
    mcpServerId: string;
  },
): import("@big-brain/shared").McpCompetenceCatalogEntry {
  const catalog = readCompetenceCatalogFromDb();
  const conflict = catalog.entries.find(
    (e) =>
      e.kind === "mcp_server" &&
      e.mcpServerId === input.mcpServerId &&
      e.competenceId !== input.competenceId,
  );
  if (conflict) {
    throw new Error("MCP server already listed in catalog");
  }
  const signature = expectedMcpSignature(env.BB_ECAN_CATALOG_KEY, {
    mcpServerId: input.mcpServerId,
    competenceId: input.competenceId,
  });
  const signed: import("@big-brain/shared").McpCompetenceCatalogEntry = {
    kind: "mcp_server",
    mcpServerId: input.mcpServerId,
    name: input.name,
    competenceId: input.competenceId,
    signature,
  };
  const rest = catalog.entries.filter(
    (e) =>
      !(e.kind === "mcp_server" && e.competenceId === input.competenceId),
  );
  writeCatalog([...rest, signed]);
  return signed;
}

export function deleteMcpCatalogEntry(
  env: Env,
  competenceId: string,
): { deleted: boolean; reason?: string } {
  const catalog = readCompetenceCatalogFromDb();
  const exists = catalog.entries.some(
    (e) => e.kind === "mcp_server" && e.competenceId === competenceId,
  );
  if (!exists) {
    return { deleted: false, reason: "MCP catalog row not found" };
  }
  const next = catalog.entries.filter(
    (e) => !(e.kind === "mcp_server" && e.competenceId === competenceId),
  );
  writeCatalog(next);
  void env;
  return { deleted: true };
}

export function upsertDatasetCatalogEntry(
  env: Env,
  input: {
    competenceId: string;
    name: string;
    datasetId: string;
  },
): import("@big-brain/shared").DatasetCompetenceCatalogEntry {
  const catalog = readCompetenceCatalogFromDb();
  const conflict = catalog.entries.find(
    (e) =>
      e.kind === "dataset" &&
      e.datasetId === input.datasetId &&
      e.competenceId !== input.competenceId,
  );
  if (conflict) {
    throw new Error("Dataset already listed in catalog");
  }
  const signature = expectedDatasetSignature(env.BB_ECAN_CATALOG_KEY, {
    datasetId: input.datasetId,
    competenceId: input.competenceId,
  });
  const signed: import("@big-brain/shared").DatasetCompetenceCatalogEntry = {
    kind: "dataset",
    datasetId: input.datasetId,
    name: input.name,
    competenceId: input.competenceId,
    signature,
  };
  const rest = catalog.entries.filter(
    (e) => !(e.kind === "dataset" && e.competenceId === input.competenceId),
  );
  writeCatalog([...rest, signed]);
  return signed;
}

export function deleteDatasetCatalogEntry(
  env: Env,
  competenceId: string,
): { deleted: boolean; reason?: string } {
  const catalog = readCompetenceCatalogFromDb();
  const exists = catalog.entries.some(
    (e) => e.kind === "dataset" && e.competenceId === competenceId,
  );
  if (!exists) {
    return { deleted: false, reason: "Dataset catalog row not found" };
  }
  const next = catalog.entries.filter(
    (e) => !(e.kind === "dataset" && e.competenceId === competenceId),
  );
  writeCatalog(next);
  void env;
  return { deleted: true };
}

export function listAllCompetenceIds(): string[] {
  return allCompetenceIds(loadEcanCompetenceCatalog().entries);
}