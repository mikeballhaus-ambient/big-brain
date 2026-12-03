import type { EcanAssuranceProfile } from "@big-brain/shared";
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
