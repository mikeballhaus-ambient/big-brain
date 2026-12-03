import type { ChatStreamErrorClass, ChatStreamRiskCode } from "@big-brain/shared";

export type ChatStreamFailureDisplay =
  | { kind: "operational"; message: string }
  | { kind: "assurance"; message: string; riskCode?: ChatStreamRiskCode }
  | { kind: "supervisor"; message: string; riskCode?: ChatStreamRiskCode };

export function classifyStreamFailure(
  message: string,
  errorClass?: ChatStreamErrorClass,
  riskCode?: ChatStreamRiskCode,
): ChatStreamFailureDisplay {
  const klass = errorClass ?? "operational_error";
  if (klass === "assurance_blocked") {
    return { kind: "assurance", message, riskCode };
  }
  if (klass === "supervisor_hold") {
    return { kind: "supervisor", message, riskCode };
  }
  return { kind: "operational", message };
}

/** ECAN judge hold banners cover supervisor holds when reference mode is on. */
export function shouldShowSupervisorSendBanner(
  failure: ChatStreamFailureDisplay,
  ecanReferenceOn: boolean,
): boolean {
  if (failure.kind !== "supervisor") return true;
  return !ecanReferenceOn;
}