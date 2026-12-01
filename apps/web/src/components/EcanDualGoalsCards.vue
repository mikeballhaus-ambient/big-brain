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
        Keep plans, retrieval, and tool results out of the chat window: a short session summary
        replaces replaying every old message, and each turn follows a fixed compile step instead of
        improvising prompts. Benchmark reports in the lab compare token use and model passes—so
        smaller models do more with less context per turn. Applied consistently, the framework
        targets roughly 30% less energy per useful reply; treat that as a hypothesis until you
        measure it on your own tasks.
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
        Policy checks before and after each reply: which datasets and tools are allowed, stricter
        modes when you need evidence not guesswork, and hard blocks on risky patterns like spinning
        up extra agents. In high-trust mode, only pre-approved tool servers may run. Session memory
        commits only when the rules pass—so what was offloaded stays visible in chat and the lab,
        not buried in the model’s hidden state.
      </p>
    </div>
  </div>
</template>