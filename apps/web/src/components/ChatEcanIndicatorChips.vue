<script setup lang="ts">
import { computed } from "vue";
import Tag from "primevue/tag";
import type { PlaneManifest } from "@big-brain/shared";
import {
  ECAN_AUDIT_RISK_SEVERITY,
  computeTurnAuditRiskBand,
  computeTurnSavingsPercent,
  formatTurnAuditLabel,
  formatTurnSavingsLabel,
  type TurnSavingsOptions,
} from "@big-brain/shared";

const props = defineProps<{
  manifest: PlaneManifest;
  ecanReferenceEnabled?: boolean;
  delegationScopesLocked?: boolean;
  ncpBenchmarkMode?: boolean;
  savingsOptions?: TurnSavingsOptions;
}>();

const savingsPercent = computed(() =>
  computeTurnSavingsPercent(props.manifest, props.savingsOptions),
);
const savingsLabel = computed(() =>
  formatTurnSavingsLabel(props.manifest, savingsPercent.value, {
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
const riskSeverity = computed(() => ECAN_AUDIT_RISK_SEVERITY[riskBand.value]);
</script>

<template>
  <div
    class="m-0 mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-surface pt-2 dark:border-surface-600"
    role="group"
    aria-label="ECAN turn indicators"
  >
    <Tag
      :value="savingsLabel"
      severity="info"
      class="!text-[11px] !font-normal"
    />
    <Tag
      :value="riskLabel"
      :severity="riskSeverity"
      class="!text-[11px] !font-normal"
    />
  </div>
</template>