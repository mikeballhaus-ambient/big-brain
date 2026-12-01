import { z } from "zod";

export const LlmJudgeVerdictSchema = z.enum([
  "allow",
  "deny",
  "human_review",
]);
export type LlmJudgeVerdict = z.infer<typeof LlmJudgeVerdictSchema>;

export const LlmJudgeResponseSchema = z.object({
  verdict: LlmJudgeVerdictSchema,
  grounded: z.enum(["yes", "no", "unclear"]),
  rationale: z.string().max(500),
});
export type LlmJudgeResponse = z.infer<typeof LlmJudgeResponseSchema>;

export function parseLlmJudgeResponse(raw: string): LlmJudgeResponse | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const text = (fenced?.[1] ?? raw).trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const json = JSON.parse(text.slice(start, end + 1)) as unknown;
    const parsed = LlmJudgeResponseSchema.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const LlmJudgeTurnRecordSchema = z.object({
  sessionId: z.string().uuid(),
  turnIndex: z.number().int().nonnegative(),
  auditRiskBand: z.string(),
  minRiskGate: z.enum(["medium", "high"]),
  verdict: LlmJudgeVerdictSchema,
  grounded: z.enum(["yes", "no", "unclear"]),
  rationale: z.string(),
  createdAt: z.string().datetime(),
});
export type LlmJudgeTurnRecord = z.infer<typeof LlmJudgeTurnRecordSchema>;