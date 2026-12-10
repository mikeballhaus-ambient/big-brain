<script setup lang="ts">
import Card from "primevue/card";
import Tag from "primevue/tag";
import type { EcanEffectiveConfig } from "@big-brain/shared";

defineProps<{
  effective: EcanEffectiveConfig;
}>();

function onLabel(on: boolean) {
  return on ? "On" : "Off";
}
</script>

<template>
  <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
    <template #title>Effective configuration</template>
    <template #subtitle>
      <span class="block text-sm text-muted-color">
        Merged env + lab overrides in use right now.
      </span>
    </template>
    <template #content>
      <ul class="m-0 list-none space-y-2 p-0 text-sm">
        <li class="flex flex-wrap items-center gap-2">
          <span class="text-muted-color">Lab overrides</span>
          <Tag
            :value="onLabel(effective.hostSettingsEnabled)"
            severity="secondary"
          />
        </li>
        <li class="flex flex-wrap items-center gap-2">
          <span class="text-muted-color">ECAN reference</span>
          <Tag :value="onLabel(effective.ecanReference)" severity="secondary" />
          <Tag :value="effective.sources.ecanReference" severity="secondary" />
        </li>
        <li class="flex flex-wrap items-center gap-2">
          <span class="text-muted-color">P0 compact compiler</span>
          <Tag :value="onLabel(effective.compactCompiler)" severity="secondary" />
          <Tag :value="effective.sources.compactCompiler" severity="secondary" />
        </li>
        <li class="flex flex-wrap items-center gap-2">
          <span class="text-muted-color">Chat prompt debug</span>
          <Tag :value="onLabel(effective.chatPromptDebug)" severity="secondary" />
          <Tag :value="effective.sources.chatPromptDebug" severity="secondary" />
        </li>
        <li class="flex flex-wrap items-center gap-2">
          <span class="text-muted-color">Tool result offload</span>
          <Tag :value="effective.toolResultOffload" severity="secondary" />
          <Tag :value="effective.sources.toolResultOffload" severity="secondary" />
        </li>
        <li class="flex flex-wrap items-center gap-2">
          <span class="text-muted-color">Assurance</span>
          <Tag :value="effective.assuranceProfile" severity="info" />
          <Tag :value="effective.sources.assuranceProfile" severity="secondary" />
        </li>
        <li class="flex flex-wrap items-center gap-2">
          <span class="text-muted-color">NCP benchmark</span>
          <Tag :value="onLabel(effective.ncpBenchmarkMode)" severity="secondary" />
          <Tag :value="effective.sources.ncpBenchmarkMode" severity="secondary" />
        </li>
        <li
          v-if="effective.ncpBenchmarkMode"
          class="flex flex-wrap items-center gap-2"
        >
          <span class="text-muted-color">Default bench arm</span>
          <Tag
            :value="effective.defaultNcpBenchArm ?? '—'"
            severity="secondary"
          />
          <span class="text-xs text-muted-color">
            Auto-apply every turn:
            {{ effective.chatApplyDefaultBenchArm ? "yes" : "no" }}
          </span>
        </li>
      </ul>
    </template>
  </Card>
</template>