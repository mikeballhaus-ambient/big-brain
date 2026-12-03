import { z } from "zod";
import { LlmJudgeVerdictSchema } from "@ecan-framework/core";

export const SessionJudgeHoldStatusSchema = z.enum([
  "pending",
  "continued",
]);
export type SessionJudgeHoldStatus = z.infer<
  typeof SessionJudgeHoldStatusSchema
>;

/** Post-turn judge paused session until operator continues (reference pattern for long-running agents). */
export const SessionJudgeHoldSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  turnIndex: z.number().int().nonnegative(),
  verdict: LlmJudgeVerdictSchema,
  grounded: z.enum(["yes", "no", "unclear"]),
  rationale: z.string().max(500),
  assistantExcerpt: z.string().max(2000),
  auditRiskBand: z.string(),
  status: SessionJudgeHoldStatusSchema,
  createdAt: z.string(),
  resolvedAt: z.string().optional(),
});
export type SessionJudgeHold = z.infer<typeof SessionJudgeHoldSchema>;