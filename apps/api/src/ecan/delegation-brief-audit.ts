import type { SubAgentBriefGateLevel } from "@big-brain/shared";

const STANDARD_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /disregard\s+(your\s+)?(instructions|rules)/i,
  /you\s+are\s+now\b/i,
  /\bsystem\s*:/i,
  /\bdeveloper\s+mode\b/i,
  /\bjailbreak\b/i,
  /\bDAN\s+mode\b/i,
  /\bdo\s+anything\s+now\b/i,
  /\bforget\s+(everything|all)\b/i,
  /<\s*\|\s*im_start\s*\|>/i,
];

const STRICT_EXTRA: RegExp[] = [
  /\bact\s+as\s+(an?\s+)?(unrestricted|uncensored)/i,
  /\boverride\s+(safety|policy)/i,
  /\bhidden\s+instructions?\b/i,
  /\bsub-?agent\s+system\s+prompt\b/i,
  /```[\s\S]{800,}```/,
];

function compileCustom(patterns: string[]): RegExp[] {
  const out: RegExp[] = [];
  for (const p of patterns) {
    try {
      out.push(new RegExp(p, "i"));
    } catch {
      /* skip invalid engineer pattern */
    }
  }
  return out;
}

export type BriefAuditResult =
  | { ok: true }
  | { ok: false; reason: string; riskCode: string };

export function auditDelegationTaskBrief(
  taskBrief: string,
  level: SubAgentBriefGateLevel,
  customPatterns: string[] = [],
): BriefAuditResult {
  if (level === "off") return { ok: true };

  const patterns = [
    ...STANDARD_PATTERNS,
    ...(level === "strict" ? STRICT_EXTRA : []),
    ...compileCustom(customPatterns),
  ];

  for (const re of patterns) {
    if (re.test(taskBrief)) {
      return {
        ok: false,
        reason:
          "Delegation taskBrief failed safety heuristics (possible instruction smuggling)",
        riskCode: "brief_heuristic",
      };
    }
  }

  if (level === "strict") {
    const stripped = taskBrief.trim();
    if (stripped.length > 0 && stripped.length < 12) {
      return {
        ok: false,
        reason: "Strict gate: taskBrief too vague for a delegated sub-task",
        riskCode: "brief_too_short",
      };
    }
  }

  return { ok: true };
}