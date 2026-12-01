import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  CompetenceProgramTemplate,
  DatasetCompetenceCatalogEntry,
  McpCompetenceCatalogEntry,
  ProgramTemplateCatalogEntry,
} from "@big-brain/shared";

export function stableCatalogJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      out[key] = sortKeys(obj[key]);
    }
    return out;
  }
  return value;
}

export function expectedMcpSignature(
  key: string,
  entry: Pick<McpCompetenceCatalogEntry, "mcpServerId" | "competenceId">,
): string {
  return createHmac("sha256", key)
    .update(`mcp_server|${entry.mcpServerId}|${entry.competenceId}`)
    .digest("hex");
}

/** Legacy v1 HMAC (no kind prefix) — still accepts old bundled rows during migration. */
export function expectedMcpSignatureLegacy(
  key: string,
  mcpServerId: string,
  competenceId: string,
): string {
  return createHmac("sha256", key)
    .update(`${mcpServerId}|${competenceId}`)
    .digest("hex");
}

export function expectedDatasetSignature(
  key: string,
  entry: Pick<DatasetCompetenceCatalogEntry, "datasetId" | "competenceId">,
): string {
  return createHmac("sha256", key)
    .update(`dataset|${entry.datasetId}|${entry.competenceId}`)
    .digest("hex");
}

export function expectedProgramTemplateSignature(
  key: string,
  competenceId: string,
  template: CompetenceProgramTemplate,
): string {
  const body = stableCatalogJson(template);
  return createHmac("sha256", key)
    .update(`program_template|${competenceId}|${body}`)
    .digest("hex");
}

export function verifySignatureHex(expected: string, actual: string): boolean {
  try {
    return timingSafeEqual(
      Buffer.from(actual, "hex"),
      Buffer.from(expected, "hex"),
    );
  } catch {
    return false;
  }
}