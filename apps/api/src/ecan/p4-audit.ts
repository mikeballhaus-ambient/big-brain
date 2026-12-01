import type { EcanAssuranceProfile } from "@big-brain/shared";
import type { Env } from "../env.js";
import { getEcanEffectiveConfig } from "./ecan-effective.js";

/**
 * Tool-name substrings treated as generic orchestration/spawn primitives.
 * Applied only when {@link isZeroSpawnTopology} is true (not a global app rule).
 * Catalog-approved delegation tools (`delegation_*`) are checked before this regex.
 */
const SPAWN_TOOL_PATTERN =
  /(?:^|[\s_-])(spawn|subagent|sub-agent|delegate_agent|create_worker|fork_agent|child_session)(?:[\s_-]|$)/i;

/** Signed host tools that may run even under zero-spawn (explicit topology exception). */
const SPAWN_POLICY_EXEMPT_TOOL_PREFIXES = ["delegation_"] as const;

/** Zero-spawn is an explicit ECAN assurance choice, not default for all chat. */
export function isZeroSpawnTopology(profile: EcanAssuranceProfile): boolean {
  return profile === "standard" || profile === "high-assurance";
}

function isSpawnPolicyExemptTool(openAiToolName: string): boolean {
  const parts = openAiToolName.split("__");
  const mcpTool = parts.length > 1 ? parts[parts.length - 1]! : openAiToolName;
  return SPAWN_POLICY_EXEMPT_TOOL_PREFIXES.some((p) => mcpTool.startsWith(p));
}

export type ToolAuditResult =
  | { ok: true }
  | { ok: false; reason: string; spawnBlocked?: boolean };

export function isEcanReferenceEnabled(env: Env): boolean {
  return getEcanEffectiveConfig(env).ecanReference;
}

export function ecanAssuranceProfile(env: Env): EcanAssuranceProfile {
  return getEcanEffectiveConfig(env).assuranceProfile;
}

export function isCompactCompilerEnabled(env: Env): boolean {
  const cfg = getEcanEffectiveConfig(env);
  return cfg.ecanReference && cfg.compactCompiler;
}

export function isNcpBenchmarkModeEffective(env: Env): boolean {
  return getEcanEffectiveConfig(env).ncpBenchmarkMode;
}

export function auditToolCall(
  openAiToolName: string,
  routeKnown: boolean,
  profile: EcanAssuranceProfile = "standard",
): ToolAuditResult {
  if (!routeKnown) {
    return { ok: false, reason: "Tool not in allowlist" };
  }

  if (
    isZeroSpawnTopology(profile) &&
    !isSpawnPolicyExemptTool(openAiToolName) &&
    SPAWN_TOOL_PATTERN.test(openAiToolName)
  ) {
    return {
      ok: false,
      reason:
        "Sub-agent and spawn-style tools are disabled for this chat session.",
      spawnBlocked: true,
    };
  }

  return { ok: true };
}

export function auditRagDatasetIds(
  requestedIds: string[],
  allowedIds: string[],
): ToolAuditResult {
  const allowed = new Set(allowedIds);
  for (const id of requestedIds) {
    if (!allowed.has(id)) {
      return { ok: false, reason: `Dataset ${id} not in scope for this agent` };
    }
  }
  return { ok: true };
}