<script setup lang="ts">
import { faBolt, faShieldHalved } from "@fortawesome/free-solid-svg-icons";
</script>

<template>
  <div class="grid gap-3 sm:grid-cols-2" aria-label="ECAN dual goals">
    <div
      class="rounded-border border border-surface bg-surface-50 p-4 dark:border-surface-600 dark:bg-surface-800"
    >
      <h2 class="m-0 flex items-center gap-2 text-sm font-semibold text-color">
        <FaIcon :icon="faBolt" class="bb-menu-fa-icon text-primary" aria-hidden="true" />
        Efficiency
      </h2>
      <p class="m-0 mt-2 text-sm leading-relaxed text-muted-color">
        Keep history lean: a short session memory replaces replaying every past message, and large
        tool results can stay in a ledger with a compact pointer in the prompt. Lab reports compare
        token use against a full-history baseline on your own workloads.
      </p>
    </div>
    <div
      class="rounded-border border border-surface bg-surface-50 p-4 dark:border-surface-600 dark:bg-surface-800"
    >
      <h2 class="m-0 flex items-center gap-2 text-sm font-semibold text-color">
        <FaIcon
          :icon="faShieldHalved"
          class="bb-menu-fa-icon text-primary"
          aria-hidden="true"
        />
        Guardrails
      </h2>
      <p class="m-0 mt-2 text-sm leading-relaxed text-muted-color">
        Policy checks decide which datasets and tools may run, block risky patterns such as rogue
        agent spawn, and commit session memory only when rules pass—so what was offloaded stays
        visible in chat and the lab, not only inside the model.
      </p>
    </div>
  </div>
</template>
