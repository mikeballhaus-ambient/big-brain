import type { AssurancePolicy } from "@big-brain/shared";
import {
  auditRagDatasetIds,
  auditToolCall,
  isZeroSpawnTopology,
  type ToolAuditResult,
} from "@ecan-framework/node";
import type { Env } from "../env.js";
import { getEcanEffectiveConfig } from "./ecan-effective.js";

export {
  auditRagDatasetIds,
  auditToolCall,
  isZeroSpawnTopology,
  type ToolAuditResult,
};

export function isEcanReferenceEnabled(env: Env): boolean {
  return getEcanEffectiveConfig(env).ecanReference;
}

/** Resolved policy id (preset name or host fork id). */
export function ecanAssuranceProfile(env: Env): string {
  return getEcanEffectiveConfig(env).assuranceProfile;
}

export function ecanAssurancePolicy(env: Env): AssurancePolicy {
  return getEcanEffectiveConfig(env).assurancePolicy;
}

/** Whether signed-catalog / strict program rules apply (preset or custom policy). */
export function isHighAssuranceEffective(env: Env): boolean {
  const policy = ecanAssurancePolicy(env);
  return (
    policy.id === "high-assurance" || policy.requireSignedCompetencies === true
  );
}

export function isCompactCompilerEnabled(env: Env): boolean {
  const cfg = getEcanEffectiveConfig(env);
  return cfg.ecanReference && cfg.compactCompiler;
}

export function isNcpBenchmarkModeEffective(env: Env): boolean {
  return getEcanEffectiveConfig(env).ncpBenchmarkMode;
}
