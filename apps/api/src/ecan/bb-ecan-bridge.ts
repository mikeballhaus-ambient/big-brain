/**
 * P4 critical-path audits for Big Brain MCP tools (THE-LAB / void bridge parity).
 * Assurance and arg policy come from ECAN lab effective config.
 */
import {
  competenceIdForSeededMcpServer,
  getRegisteredTool,
  stripServerPrefix,
  type AssurancePolicy,
} from "@big-brain/shared";
import {
  auditHostToolInvocation,
  refuseHostToolPayload,
  type HostToolAuditVerdict,
} from "@ecan-framework/node";
import type { Env } from "../env.js";
import { getBbEcanRuntime, getBbToolRegistry } from "./bb-ecan-runtime.js";
import {
  auditMcpToolArguments,
  getEffectiveMcpToolArgPolicy,
} from "./mcp-tool-arg-audit.js";
import {
  ecanAssurancePolicy,
  isEcanReferenceEnabled,
} from "./p4-audit.js";

export type BbEcanAuditVerdict =
  | HostToolAuditVerdict
  | { ok: true; skipped?: boolean };

export type AuditBbToolInvocationInput = {
  env: Env;
  openAiToolName: string;
  routeKnown: boolean;
  mcpServerId?: string;
  mcpToolName?: string;
  args?: Record<string, unknown>;
  assurancePolicy?: AssurancePolicy;
};

function claimFields(policy: AssurancePolicy) {
  return {
    assuranceProfile: policy.id,
    assurancePolicyId: policy.id,
    zeroSpawn: policy.zeroSpawn,
  };
}

function resolveAuditToolName(input: AuditBbToolInvocationInput): string {
  if (input.routeKnown && input.mcpToolName) {
    return input.mcpToolName;
  }
  return stripServerPrefix(input.openAiToolName);
}

function argAuditFallback(
  env: Env,
  policy: AssurancePolicy,
  input: AuditBbToolInvocationInput,
  auditName: string,
): HostToolAuditVerdict | null {
  const argPolicy = getEffectiveMcpToolArgPolicy(env);
  if (
    !argPolicy?.enabled ||
    !input.routeKnown ||
    !input.mcpServerId ||
    !input.mcpToolName
  ) {
    return null;
  }

  const registry = getBbToolRegistry();
  const tool = getRegisteredTool(registry, auditName);
  const projected = tool?.projectAuditArgs?.(auditName, input.args ?? {});
  if (projected) {
    return null;
  }

  const argAudit = auditMcpToolArguments(argPolicy, {
    mcpServerId: input.mcpServerId,
    mcpToolName: input.mcpToolName,
    arguments: input.args ?? {},
  });
  if (argAudit.ok) {
    return null;
  }
  return {
    ok: false,
    error: "ecan_refused",
    reason: argAudit.reason,
    surface: "args",
    riskCode: argAudit.riskCode,
    ...claimFields(policy),
  };
}

export function auditBbToolInvocation(
  input: AuditBbToolInvocationInput,
): BbEcanAuditVerdict {
  if (!isEcanReferenceEnabled(input.env)) {
    return { ok: true, skipped: true };
  }

  const policy = input.assurancePolicy ?? ecanAssurancePolicy(input.env);
  const auditName = resolveAuditToolName(input);
  const args = input.args ?? {};
  const runtime = getBbEcanRuntime(input.env);
  const registry = getBbToolRegistry();
  const argPolicy = getEffectiveMcpToolArgPolicy(input.env) ?? { enabled: false };

  const verdict = auditHostToolInvocation({
    toolName: auditName,
    args,
    policy,
    routeKnown: input.routeKnown,
    argPolicy,
    mcpServerId: input.mcpServerId,
    resolveCompetenceId: competenceIdForSeededMcpServer,
    toolSurface: runtime.tools,
    registry,
    // BB controlled delegation stays on HTTP gate + subAgentPolicy; not blocked here.
  });

  if (!verdict.ok) {
    return verdict;
  }

  const fallback = argAuditFallback(input.env, policy, input, auditName);
  if (fallback && !fallback.ok) {
    return fallback;
  }

  return verdict;
}

/**
 * Golden eval helper — OpenAI-style tool name only (no MCP route).
 * `assuranceProfile` may be a preset id string (e.g. `standard`).
 */
export function auditBbOpenAiToolCall(
  env: Env,
  openAiToolName: string,
  routeKnown: boolean,
  assuranceProfile: AssurancePolicy | string = "standard",
): BbEcanAuditVerdict {
  return auditHostToolInvocation({
    toolName: stripServerPrefix(openAiToolName),
    args: {},
    policy: assuranceProfile,
    routeKnown,
    argPolicy: { enabled: false },
    toolSurface: getBbEcanRuntime(env).tools,
    registry: getBbToolRegistry(),
  });
}

export function refuseBbHostToolPayload(
  verdict: Extract<HostToolAuditVerdict, { ok: false }>,
): string {
  return refuseHostToolPayload(verdict);
}