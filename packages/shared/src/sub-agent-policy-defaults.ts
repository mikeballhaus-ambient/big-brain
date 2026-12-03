import {
  DEFAULT_SUB_AGENT_POLICY as ECAN_DEFAULT_SUB_AGENT_POLICY,
  SubAgentPolicySchema,
  type SubAgentPolicy,
} from "@ecan-framework/core";

/**
 * Big Brain product defaults for sub-agent / delegation policy.
 * Framework schema defaults live in `@ecan-framework/core` without `bb.*` ids.
 */
export const DEFAULT_SUB_AGENT_POLICY: SubAgentPolicy =
  SubAgentPolicySchema.parse({
    ...ECAN_DEFAULT_SUB_AGENT_POLICY,
    defaultChildProgramTemplateId: "bb.program.delegate-child.v1",
  });
