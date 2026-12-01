import {
  DEFAULT_SUB_AGENT_POLICY,
  SubAgentPolicySchema,
  type SubAgentPolicy,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { readEcanLabSettings } from "./ecan-lab-store.js";
import { ecanAssuranceProfile, isEcanReferenceEnabled } from "./p4-audit.js";
import { isEcanLabApiEnabled } from "./ecan-lab-store.js";

/** Resolved sub-agent policy for delegation gate (companion API; ECAN bolt-on). */
export function getEffectiveSubAgentPolicy(env: Env): SubAgentPolicy {
  const base = SubAgentPolicySchema.parse(DEFAULT_SUB_AGENT_POLICY);
  if (!isEcanLabApiEnabled(env)) {
    return applyAssuranceDefaults(env, base);
  }
  const lab = readEcanLabSettings(env);
  const merged = SubAgentPolicySchema.parse({
    ...base,
    ...lab.subAgentPolicy,
  });
  return applyAssuranceDefaults(env, merged);
}

function applyAssuranceDefaults(
  env: Env,
  policy: SubAgentPolicy,
): SubAgentPolicy {
  if (!isEcanReferenceEnabled(env)) return policy;
  const profile = ecanAssuranceProfile(env);
  if (profile === "high-assurance") {
    return {
      ...policy,
      gateEnabled: true,
      briefGateLevel:
        policy.briefGateLevel === "off" ? "standard" : policy.briefGateLevel,
      requireChildProgramTemplate: true,
      allowedChildTemplateIds:
        policy.allowedChildTemplateIds?.length
          ? policy.allowedChildTemplateIds
          : ["bb.program.delegate-child.v1"],
    };
  }
  if (profile === "standard") {
    return {
      ...policy,
      gateEnabled: policy.gateEnabled !== false,
      briefGateLevel:
        policy.briefGateLevel === "off" ? "standard" : policy.briefGateLevel,
    };
  }
  return policy;
}