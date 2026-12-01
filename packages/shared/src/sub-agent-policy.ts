import { z } from "zod";

/** How aggressively to scan delegation `taskBrief` before opening a child tab. */
export const SubAgentBriefGateLevelSchema = z.enum(["off", "standard", "strict"]);
export type SubAgentBriefGateLevel = z.infer<
  typeof SubAgentBriefGateLevelSchema
>;

/**
 * Engineer-tunable sub-agent (delegation) controls — stored in SQLite `ecan_lab_policy`
 * (`subAgentPolicy` field). One-time seed from `data/ecan-lab.json`. Applies to companion delegation API always.
 */
export const SubAgentPolicySchema = z.object({
  /** Master gate before `POST /sessions/delegations` creates a row / WS tab event. */
  gateEnabled: z.boolean().default(true),
  briefGateLevel: SubAgentBriefGateLevelSchema.default("standard"),
  /** Require catalog child template id on every delegation request. */
  requireChildProgramTemplate: z.boolean().default(false),
  /** If non-empty, `childProgramTemplateId` must be one of these. */
  allowedChildTemplateIds: z
    .array(z.string().min(3).max(64))
    .max(16)
    .optional(),
  /** Applied when caller omits `childProgramTemplateId` and policy requires one. */
  defaultChildProgramTemplateId: z
    .string()
    .min(3)
    .max(64)
    .default("bb.program.delegate-child.v1"),
  /** Policy cap on request `maxChildTurns`; `0` = no cap. */
  maxChildTurnsCap: z.number().int().min(0).max(10).default(10),
  /** Concurrent active delegations per parent tab; `0` = unlimited. */
  maxActiveDelegationsPerParent: z.number().int().min(0).max(50).default(8),
  /** When delegation links a todo, brief must mention the todo title (normalized). */
  requireTodoTitleMatch: z.boolean().default(false),
  /** Engineer-supplied regex strings (RE2); merged with built-in lists per gate level. */
  blockedBriefPatterns: z.array(z.string().max(200)).max(32).optional(),
});
export type SubAgentPolicy = z.infer<typeof SubAgentPolicySchema>;

export const DEFAULT_SUB_AGENT_POLICY: SubAgentPolicy =
  SubAgentPolicySchema.parse({});