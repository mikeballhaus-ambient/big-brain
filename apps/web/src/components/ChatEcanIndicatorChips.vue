<script setup lang="ts">
import { computed } from "vue";
import type { PlaneManifest } from "@big-brain/shared";
import {
  ECAN_AUDIT_RISK_SEVERITY,
  computeTurnAuditRiskBand,
  cumulativePromptTokenPairForTurn,
  formatCumulativeSavingsTooltip,
  formatTurnAuditLabel,
  type TurnSavingsLabelOptions,
} from "@big-brain/shared";

const props = defineProps<{
  manifest: PlaneManifest;
  /** Assistant turns through this message (inclusive), in order. */
  manifestsThroughThisTurn: PlaneManifest[];
  ecanReferenceEnabled?: boolean;
  delegationScopesLocked?: boolean;
  ncpBenchmarkMode?: boolean;
  savingsOptions?: TurnSavingsLabelOptions;
}>();

const tokenPair = computed(() =>
  cumulativePromptTokenPairForTurn(props.manifestsThroughThisTurn),
);

const savingsTooltip = computed(() =>
  formatCumulativeSavingsTooltip(props.manifestsThroughThisTurn, {
    ncpBenchmarkMode: props.ncpBenchmarkMode,
    ...props.savingsOptions,
  }),
);

const riskBand = computed(() =>
  computeTurnAuditRiskBand(props.manifest, {
    ecanReferenceEnabled: props.ecanReferenceEnabled,
    delegationScopesLocked: props.delegationScopesLocked,
  }),
);
const riskLabel = computed(() => formatTurnAuditLabel(riskBand.value, props.manifest));

const riskChipClass = computed(() => {
  const s = ECAN_AUDIT_RISK_SEVERITY[riskBand.value];
  if (s === "danger") {
    return "bg-red-500/15 text-red-800 dark:text-red-200";
  }
  if (s === "warn") {
    return "bg-amber-500/15 text-amber-900 dark:text-amber-200";
  }
  if (s === "success") {
    return "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200";
  }
  return "bg-surface-200 text-muted-color dark:bg-surface-700";
});

function tokChip(n: number | null): string {
  return n != null ? `~${n.toLocaleString()}` : "—";
}
</script>

<template>
  <div
    class="m-0 mt-2 flex w-full min-w-0 flex-wrap items-center gap-2 border-t border-surface pt-2 dark:border-surface-600"
    role="group"
    aria-label="ECAN session prompt totals through this turn"
  >
    <span
      v-tooltip.bottom="savingsTooltip"
      class="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-sky-500/15 px-2 py-1 text-[11px] font-normal leading-snug text-sky-800 dark:text-sky-200"
    >
      <span class="font-medium uppercase tracking-wide">ECAN</span>
      <span>{{ tokChip(tokenPair.ecanTokens) }}</span>
    </span>
    <span
      v-tooltip.bottom="savingsTooltip"
      class="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-surface-200 px-2 py-1 text-[11px] font-normal leading-snug text-color dark:bg-surface-700"
    >
      <span class="font-medium uppercase tracking-wide text-muted-color"
        >Baseline</span
      >
      <span>{{ tokChip(tokenPair.baselineTokens) }}</span>
    </span>
    <span
      class="ml-auto inline-block shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-normal leading-snug"
      :class="riskChipClass"
    >
      {{ riskLabel }}
    </span>
  </div>
</template>