import { z } from "zod";
import { LlmJudgeVerdictSchema } from "@ecan-framework/core";
import { SessionDelegationRequestSchema } from "./session-delegation.js";

export const DelegationJudgeHoldStatusSchema = z.enum([
  "pending_human_review",
  "approved",
  "rejected",
  "denied",
]);
export type DelegationJudgeHoldStatus = z.infer<
  typeof DelegationJudgeHoldStatusSchema
>;

export const DelegationJudgeHoldSchema = z.object({
  id: z.string().uuid(),
  parentSessionId: z.string().uuid(),
  title: z.string(),
  taskBrief: z.string(),
  verdict: LlmJudgeVerdictSchema,
  grounded: z.enum(["yes", "no", "unclear"]),
  rationale: z.string().max(500),
  status: DelegationJudgeHoldStatusSchema,
  request: SessionDelegationRequestSchema,
  createdAt: z.string().datetime(),
  resolvedAt: z.string().datetime().optional(),
});
export type DelegationJudgeHold = z.infer<typeof DelegationJudgeHoldSchema>;