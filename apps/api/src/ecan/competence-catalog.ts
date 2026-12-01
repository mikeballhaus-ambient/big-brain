import {
  type EcanCompetenceCatalog,
  type EcanAssuranceProfile,
  type CompetenceProgramTemplate,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { isEcanReferenceEnabled } from "./p4-audit.js";
import {
  expectedDatasetSignature,
  expectedMcpSignature,
  expectedMcpSignatureLegacy,
  expectedProgramTemplateSignature,
  verifySignatureHex,
} from "./competence-catalog-signing.js";
import {
  readCompetenceCatalogFromDb,
  seedCompetenceCatalogFromJson,
} from "./competence-catalog-db.js";

let cached: EcanCompetenceCatalog | null = null;

export function invalidateCompetenceCatalogCache(): void {
  cached = null;
}

export function ensureCompetenceCatalogReady(env: Env): void {
  if (seedCompetenceCatalogFromJson(env)) {
    cached = null;
  }
}

/** v2 catalog (MCP + datasets + program templates) — SQLite source of truth. */
export function loadEcanCompetenceCatalog(): EcanCompetenceCatalog {
  if (cached) return cached;
  cached = readCompetenceCatalogFromDb();
  return cached;
}

/** @deprecated alias */
export function loadMcpCompetenceCatalog(): EcanCompetenceCatalog {
  return loadEcanCompetenceCatalog();
}

export function catalogMcpEntries() {
  return loadEcanCompetenceCatalog().entries.filter((e) => e.kind === "mcp_server");
}

export function catalogDatasetEntries() {
  return loadEcanCompetenceCatalog().entries.filter((e) => e.kind === "dataset");
}

export function catalogProgramTemplateEntries() {
  return loadEcanCompetenceCatalog().entries.filter(
    (e) => e.kind === "program_template",
  );
}

export function verifyCatalogEntry(
  env: Env,
  entry: EcanCompetenceCatalog["entries"][number],
): boolean {
  const key = env.BB_ECAN_CATALOG_KEY;
  if (entry.kind === "mcp_server") {
    return (
      verifySignatureHex(expectedMcpSignature(key, entry), entry.signature) ||
      verifySignatureHex(
        expectedMcpSignatureLegacy(key, entry.mcpServerId, entry.competenceId),
        entry.signature,
      )
    );
  }
  if (entry.kind === "dataset") {
    const expected = expectedDatasetSignature(key, entry);
    return verifySignatureHex(expected, entry.signature);
  }
  const expected = expectedProgramTemplateSignature(
    key,
    entry.competenceId,
    entry.template,
  );
  return verifySignatureHex(expected, entry.signature);
}

export function isServerInSignedCatalog(
  env: Env,
  mcpServerId: string,
): boolean {
  const entry = catalogMcpEntries().find(
    (e) => e.kind === "mcp_server" && e.mcpServerId === mcpServerId,
  );
  if (!entry) return false;
  return verifyCatalogEntry(env, entry);
}

export function isDatasetInSignedCatalog(
  env: Env,
  datasetId: string,
): boolean {
  const entry = catalogDatasetEntries().find(
    (e) => e.kind === "dataset" && e.datasetId === datasetId,
  );
  if (!entry) return false;
  return verifyCatalogEntry(env, entry);
}

export function getProgramTemplateById(
  competenceId: string,
): CompetenceProgramTemplate | undefined {
  const entry = catalogProgramTemplateEntries().find(
    (e) => e.kind === "program_template" && e.competenceId === competenceId,
  );
  return entry?.kind === "program_template" ? entry.template : undefined;
}

export function filterMcpServersByAssurance(
  env: Env,
  serverIds: string[],
  profile: EcanAssuranceProfile,
): { allowed: string[]; rejected: string[] } {
  if (
    !isEcanReferenceEnabled(env) ||
    profile !== "high-assurance" ||
    serverIds.length === 0
  ) {
    return { allowed: serverIds, rejected: [] };
  }
  const allowed: string[] = [];
  const rejected: string[] = [];
  for (const id of serverIds) {
    if (isServerInSignedCatalog(env, id)) allowed.push(id);
    else rejected.push(id);
  }
  return { allowed, rejected };
}

export function auditRetrieveDatasetsSigned(
  env: Env,
  datasetIds: string[],
): { ok: true } | { ok: false; reason: string } {
  for (const id of datasetIds) {
    if (!isDatasetInSignedCatalog(env, id)) {
      return {
        ok: false,
        reason: `Dataset ${id} is not in signed competence catalog (high-assurance)`,
      };
    }
  }
  return { ok: true };
}