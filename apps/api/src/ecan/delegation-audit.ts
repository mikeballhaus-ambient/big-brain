import type { SessionDelegationRequest } from "@big-brain/shared";
import type { Env } from "../env.js";
import {
  ecanAssuranceProfile,
  isEcanReferenceEnabled,
} from "./p4-audit.js";
import {
  getProgramTemplateById,
  isDatasetInSignedCatalog,
  isServerInSignedCatalog,
} from "./competence-catalog.js";

export type DelegationAuditResult =
  | { ok: true }
  | { ok: false; reason: string };

/** ECAN bolt-on: stricter rules when reference + high-assurance. */
export function auditSessionDelegationRequest(
  env: Env,
  body: SessionDelegationRequest,
): DelegationAuditResult {
  if (!isEcanReferenceEnabled(env)) {
    return { ok: true };
  }
  const profile = ecanAssuranceProfile(env);
  if (profile !== "high-assurance") {
    return { ok: true };
  }

  if (!body.childProgramTemplateId) {
    return {
      ok: false,
      reason:
        "High-assurance: childProgramTemplateId required for delegation",
    };
  }
  const template = getProgramTemplateById(body.childProgramTemplateId);
  if (!template) {
    return {
      ok: false,
      reason: `Unsigned or unknown program template ${body.childProgramTemplateId}`,
    };
  }

  for (const datasetId of body.childDatasetIds ?? []) {
    if (!isDatasetInSignedCatalog(env, datasetId)) {
      return { ok: false, reason: `Unsigned dataset ${datasetId}` };
    }
  }

  if (template.tools.allowedMcpServerIds?.length) {
    const allowed = new Set(template.tools.allowedMcpServerIds);
    for (const mcpId of body.childMcpServerIds ?? []) {
      if (!allowed.has(mcpId)) {
        return {
          ok: false,
          reason: `MCP server ${mcpId} not allowed by child template`,
        };
      }
      if (!isServerInSignedCatalog(env, mcpId)) {
        return { ok: false, reason: `Unsigned MCP server ${mcpId}` };
      }
    }
  }

  return { ok: true };
}