import { z } from "zod";

/** How the web client should surface a failed chat stream (pre-stream HTTP or fatal SSE). */
export const ChatStreamErrorClassSchema = z.enum([
  "assurance_blocked",
  "supervisor_hold",
  "operational_error",
]);
export type ChatStreamErrorClass = z.infer<typeof ChatStreamErrorClassSchema>;

export const ChatStreamRiskCodeSchema = z.enum([
  "request_invalid",
  "ncp_bench_config",
  "rag_scope",
  "mcp_catalog",
  "program_catalog",
  "program_template_fit",
  "program_template_memory",
  "mcp_scope",
  "program_compile",
  "program_audit",
  "delegation_judge_hold",
  "session_judge_hold",
]);
export type ChatStreamRiskCode = z.infer<typeof ChatStreamRiskCodeSchema>;

export const ChatStreamErrorBodySchema = z.object({
  error: z.string(),
  errorClass: ChatStreamErrorClassSchema,
  riskCode: ChatStreamRiskCodeSchema.optional(),
  details: z.unknown().optional(),
});
export type ChatStreamErrorBody = z.infer<typeof ChatStreamErrorBodySchema>;

/** Map HA program pre-exec `reason` strings to a stable risk code for UI / telemetry. */
export function classifyProgramAuditDenyReason(reason: string): ChatStreamRiskCode {
  if (reason.includes("not in signed competence catalog")) {
    return "mcp_catalog";
  }
  if (reason.startsWith("No signed program template")) {
    return "program_catalog";
  }
  if (
    reason.startsWith("Template disallows") ||
    reason.includes("for template") ||
    reason.startsWith("Program intent") ||
    reason.includes("not in template allowlist")
  ) {
    return "program_template_fit";
  }
  if (reason.startsWith("Memory read key") || reason.startsWith("Memory write key")) {
    return "program_template_memory";
  }
  if (reason.startsWith("Dataset") && reason.includes("not in agent scope")) {
    return "rag_scope";
  }
  if (reason.startsWith("MCP server")) {
    return "mcp_scope";
  }
  if (reason.startsWith("CompetenceProgram schema")) {
    return "program_compile";
  }
  if (reason.includes("Retrieve enabled without query")) {
    return "program_audit";
  }
  return "program_audit";
}

export function parseChatStreamErrorBody(
  value: unknown,
): ChatStreamErrorBody | null {
  const parsed = ChatStreamErrorBodySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}