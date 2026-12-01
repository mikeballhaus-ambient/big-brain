import type { NcpBenchArm, PlaneManifest } from "./ecan.js";

/** Session / turn assurance band for chat UI (deterministic; no LLM judge). */
export const ECAN_AUDIT_RISK_BANDS = [
  "companion",
  "low",
  "medium",
  "high",
] as const;
export type EcanAuditRiskBand = (typeof ECAN_AUDIT_RISK_BANDS)[number];

export const ECAN_AUDIT_RISK_LABELS: Record<EcanAuditRiskBand, string> = {
  companion: "Companion",
  low: "Low risk",
  medium: "Medium risk",
  high: "High risk",
};

export const ECAN_AUDIT_RISK_SEVERITY: Record<
  EcanAuditRiskBand,
  "secondary" | "success" | "warn" | "danger"
> = {
  companion: "secondary",
  low: "success",
  medium: "warn",
  high: "danger",
};

export const NCP_BENCH_ARM_SHORT: Record<NcpBenchArm, string> = {
  a: "A",
  b: "B",
  c: "C",
  ecan: "ECAN",
};

const BAND_RANK: Record<EcanAuditRiskBand, number> = {
  companion: 0,
  low: 1,
  medium: 2,
  high: 3,
};

export function maxAuditRiskBand(
  a: EcanAuditRiskBand,
  b: EcanAuditRiskBand,
): EcanAuditRiskBand {
  return BAND_RANK[b] > BAND_RANK[a] ? b : a;
}

/** Heuristic companion baseline when server did not send a counterfactual gap. */
export function computeFallbackCounterfactualTokens(
  priorManifests: PlaneManifest[],
  userMessageCount: number,
): number | null {
  if (userMessageCount <= 1 || priorManifests.length === 0) return null;
  const samples = priorManifests
    .map((m) => m.estimatedPromptTokens ?? m.ncpE?.estimatedPromptTokens)
    .filter((n): n is number => n != null && n > 0);
  if (samples.length === 0) return null;
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  return Math.max(1, Math.round(avg * userMessageCount));
}

export type TurnSavingsOptions = {
  /** When manifest lacks counterfactualPromptTokens or baseline ≤ actual. */
  fallbackCounterfactualTokens?: number | null;
};

export function computeTurnSavingsPercent(
  manifest: Pick<
    PlaneManifest,
    "estimatedPromptTokens" | "counterfactualPromptTokens"
  >,
  options?: TurnSavingsOptions,
): number | null {
  const actual = manifest.estimatedPromptTokens;
  if (actual == null) return null;

  let baseline = manifest.counterfactualPromptTokens;
  if (baseline == null || baseline <= actual) {
    const fallback = options?.fallbackCounterfactualTokens;
    if (fallback != null && fallback > actual) {
      baseline = fallback;
    } else if (baseline == null || baseline <= actual) {
      return null;
    }
  }

  return Math.min(99, Math.round((1 - actual / baseline) * 100));
}

export type TurnAuditRiskOptions = {
  ecanReferenceEnabled?: boolean;
  /** Delegated child tab with locked scopes — bounded but elevated review. */
  delegationScopesLocked?: boolean;
};

export function computeTurnAuditRiskBand(
  manifest: PlaneManifest,
  options?: TurnAuditRiskOptions,
): EcanAuditRiskBand {
  const ecanOn =
    options?.ecanReferenceEnabled ??
    manifest.planesActive.includes("P4");
  const blocked = manifest.p4.toolCallsBlocked ?? 0;
  const profile = manifest.p4.assuranceProfile;
  const owmBlocked =
    manifest.owmCommit?.committed === false &&
    Boolean(manifest.owmCommit?.blockReason);

  let band: EcanAuditRiskBand;

  if (!ecanOn) {
    band = blocked > 0 ? "medium" : "companion";
  } else if (blocked > 0 || owmBlocked) {
    band = "high";
  } else if (profile === "high-assurance") {
    band = "medium";
  } else if (manifest.p4.spawnPrimitivesBlocked && profile !== "baseline") {
    band = "low";
  } else {
    band = "low";
  }

  if (options?.delegationScopesLocked) {
    band = maxAuditRiskBand(band, "medium");
  }

  return band;
}

export type TurnSavingsLabelOptions = TurnSavingsOptions & {
  ncpBenchmarkMode?: boolean;
};

export function formatTurnSavingsLabel(
  manifest: PlaneManifest,
  savingsPercent: number | null,
  options?: TurnSavingsLabelOptions,
): string {
  const arm = manifest.ncpBenchArm;
  const armPrefix =
    options?.ncpBenchmarkMode && arm
      ? `${NCP_BENCH_ARM_SHORT[arm]} · `
      : "";

  const tokens = manifest.estimatedPromptTokens ?? manifest.ncpE?.estimatedPromptTokens;
  if (savingsPercent != null && savingsPercent > 0) {
    return `${armPrefix}~${savingsPercent}% prompt savings`;
  }
  if (tokens != null) {
    return `${armPrefix}~${tokens} prompt tok`;
  }
  return `${armPrefix}Prompt size —`;
}

export function formatTurnAuditLabel(
  band: EcanAuditRiskBand,
  manifest: PlaneManifest,
): string {
  const blocked = manifest.p4.toolCallsBlocked ?? 0;
  if (band === "companion") {
    return blocked > 0 ? `Companion · ${blocked} blocked` : "Companion";
  }
  const base = ECAN_AUDIT_RISK_LABELS[band];
  if (blocked > 0) return `${base} · ${blocked} blocked`;
  return base;
}

export type EcanSessionIndicatorsContext = {
  preTurnAuditFailures?: number;
  delegationScopesLocked?: boolean;
  ncpBenchArm?: NcpBenchArm;
  ncpBenchmarkMode?: boolean;
};

export type EcanSessionIndicatorsRollup = {
  auditRiskBand: EcanAuditRiskBand;
  cumulativeSavingsPercent: number | null;
  assistantTurns: number;
  /** Latest NCP arm seen on assistant manifests (for tab label). */
  lastNcpBenchArm?: NcpBenchArm;
};

/** Roll up assistant manifests + session-level audit signals for tab strip. */
export function rollupSessionEcanIndicators(
  manifests: PlaneManifest[],
  context?: EcanSessionIndicatorsContext,
): EcanSessionIndicatorsRollup {
  const assistantTurns = manifests.length;
  const preFailures = context?.preTurnAuditFailures ?? 0;

  if (assistantTurns === 0 && preFailures === 0 && !context?.delegationScopesLocked) {
    return {
      auditRiskBand: "companion",
      cumulativeSavingsPercent: null,
      assistantTurns: 0,
    };
  }

  let auditRiskBand: EcanAuditRiskBand =
    assistantTurns === 0 ? "companion" : "low";

  if (assistantTurns > 0) {
    const bands = manifests.map((m) => computeTurnAuditRiskBand(m));
    auditRiskBand = bands.reduce(
      (max, b) => maxAuditRiskBand(max, b),
      "companion" as EcanAuditRiskBand,
    );
  }

  if (preFailures > 0) {
    auditRiskBand = maxAuditRiskBand(
      auditRiskBand,
      preFailures >= 2 ? "high" : "medium",
    );
  }
  if (context?.delegationScopesLocked) {
    auditRiskBand = maxAuditRiskBand(auditRiskBand, "medium");
  }

  const savings = manifests
    .map((m, idx) => {
      const prior = manifests.slice(0, idx);
      const fallback = computeFallbackCounterfactualTokens(prior, m.promptMessageCount ?? 0);
      return computeTurnSavingsPercent(m, { fallbackCounterfactualTokens: fallback });
    })
    .filter((p): p is number => p != null);

  const cumulativeSavingsPercent =
    savings.length > 0
      ? Math.round(savings.reduce((a, b) => a + b, 0) / savings.length)
      : null;

  const lastNcpBenchArm =
    context?.ncpBenchArm ??
    [...manifests].reverse().find((m) => m.ncpBenchArm)?.ncpBenchArm;

  return {
    auditRiskBand,
    cumulativeSavingsPercent,
    assistantTurns,
    lastNcpBenchArm,
  };
}

export function formatSessionSavingsMicroLabel(
  rollup: EcanSessionIndicatorsRollup,
  context?: EcanSessionIndicatorsContext,
): string | null {
  const show =
    rollup.assistantTurns > 0 ||
    (context?.preTurnAuditFailures ?? 0) > 0 ||
    context?.delegationScopesLocked;
  if (!show) return null;

  const arm =
    context?.ncpBenchmarkMode && (context.ncpBenchArm ?? rollup.lastNcpBenchArm)
      ? NCP_BENCH_ARM_SHORT[context.ncpBenchArm ?? rollup.lastNcpBenchArm!]
      : null;
  const prefix = arm ? `${arm} · ` : "";

  if (rollup.assistantTurns > 0 &&
    rollup.cumulativeSavingsPercent != null &&
    rollup.cumulativeSavingsPercent > 0) {
    return `${prefix}~${rollup.cumulativeSavingsPercent}% save`;
  }
  if (rollup.assistantTurns > 0) {
    return `${prefix}— save`;
  }
  return `${prefix}— save`;
}

export function formatSessionRiskMicroLabel(
  rollup: EcanSessionIndicatorsRollup,
  context?: EcanSessionIndicatorsContext,
): string {
  if (!sessionHasIndicatorSignals(rollup.assistantTurns, context)) {
    return "—";
  }
  return ECAN_AUDIT_RISK_LABELS[rollup.auditRiskBand];
}

export function sessionHasIndicatorSignals(
  assistantTurns: number,
  context?: EcanSessionIndicatorsContext,
): boolean {
  return (
    assistantTurns > 0 ||
    (context?.preTurnAuditFailures ?? 0) > 0 ||
    Boolean(context?.delegationScopesLocked)
  );
}