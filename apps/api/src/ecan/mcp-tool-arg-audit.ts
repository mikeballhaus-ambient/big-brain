import {
  competenceIdForSeededMcpServer,
  McpToolArgPolicySchema,
  type McpToolArgPolicy,
} from "@big-brain/shared";
import {
  auditMcpToolArguments as auditMcpToolArgumentsCore,
  type McpToolArgAuditInput,
  type McpToolArgAuditResult,
} from "@ecan-framework/node";
import type { Env } from "../env.js";
import { isEcanReferenceEnabled } from "./p4-audit.js";
import { readEcanLabSettings } from "./ecan-lab-store.js";

export type { McpToolArgAuditInput, McpToolArgAuditResult };

export function auditMcpToolArguments(
  policy: McpToolArgPolicy,
  input: McpToolArgAuditInput,
): McpToolArgAuditResult {
  return auditMcpToolArgumentsCore(policy, input, {
    resolveCompetenceId: competenceIdForSeededMcpServer,
  });
}

export function getEffectiveMcpToolArgPolicy(env: Env): McpToolArgPolicy | null {
  if (!isEcanReferenceEnabled(env)) return null;
  const lab = readEcanLabSettings(env);
  if (!lab.mcpToolArgPolicy) return null;
  try {
    return McpToolArgPolicySchema.parse(lab.mcpToolArgPolicy);
  } catch {
    return null;
  }
}

export function isMcpToolArgAuditActive(env: Env): boolean {
  const policy = getEffectiveMcpToolArgPolicy(env);
  return Boolean(policy?.enabled);
}
