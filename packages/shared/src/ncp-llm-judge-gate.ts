import type { EcanLlmJudgeMinRisk } from "./ecan.js";
import type { EcanAuditRiskBand } from "./ecan-chat-indicators.js";

const BAND_RANK: Record<EcanAuditRiskBand, number> = {
  companion: 0,
  low: 1,
  medium: 2,
  high: 3,
};

/** LLM judge runs only when turn audit band meets this floor (not on every turn). */
export function llmJudgeMeetsAuditThreshold(
  band: EcanAuditRiskBand,
  min: EcanLlmJudgeMinRisk,
): boolean {
  if (min === "off") return false;
  const floor = min === "high" ? 3 : 2;
  return BAND_RANK[band] >= floor;
}