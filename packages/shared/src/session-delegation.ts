import { z } from "zod";

export const SessionDelegationStatusSchema = z.enum([
  "pending_ui",
  "active",
  "completed",
  "failed",
  "cancelled",
]);
export type SessionDelegationStatus = z.infer<
  typeof SessionDelegationStatusSchema
>;

/** Core delegation request — same shape with or without ECAN reference mode. */
export const SessionDelegationRequestSchema = z.object({
  parentSessionId: z.string().uuid(),
  title: z.string().min(1).max(120),
  taskBrief: z.string().min(1).max(4000),
  childDatasetIds: z.array(z.string().uuid()).max(8).optional(),
  childMcpServerIds: z.array(z.string().uuid()).max(8).optional(),
  ragEnabled: z.boolean().optional(),
  maxChildTurns: z.number().int().positive().max(10).optional(),
  todoId: z.string().uuid().optional(),
  /** Required under ECAN high-assurance; optional in companion mode. */
  childProgramTemplateId: z.string().min(3).max(64).optional(),
});
export type SessionDelegationRequest = z.infer<
  typeof SessionDelegationRequestSchema
>;

export const SessionDelegationBindSchema = z.object({
  childSessionId: z.string().uuid(),
});
export type SessionDelegationBind = z.infer<typeof SessionDelegationBindSchema>;

export const SessionDelegationCompleteSchema = z.object({
  childSessionId: z.string().uuid(),
  resultSummary: z.string().min(1).max(8000),
  status: z.enum(["completed", "failed"]).optional(),
});
export type SessionDelegationComplete = z.infer<
  typeof SessionDelegationCompleteSchema
>;

export const SessionDelegationSchema = z.object({
  id: z.string().uuid(),
  parentSessionId: z.string().uuid(),
  childSessionId: z.string().uuid().optional(),
  status: SessionDelegationStatusSchema,
  title: z.string(),
  taskBrief: z.string(),
  childDatasetIds: z.array(z.string().uuid()),
  childMcpServerIds: z.array(z.string().uuid()),
  ragEnabled: z.boolean(),
  maxChildTurns: z.number().int(),
  todoId: z.string().uuid().optional(),
  childProgramTemplateId: z.string().optional(),
  resultSummary: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SessionDelegation = z.infer<typeof SessionDelegationSchema>;