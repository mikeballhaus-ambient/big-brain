<script setup lang="ts">
import { computed, ref } from "vue";
import type { PlaneManifest } from "@big-brain/shared";

const props = defineProps<{
  manifest: PlaneManifest;
}>();

const open = ref(false);

const retrieveLine = computed(() => {
  const r = props.manifest.competenceProgramDetail?.retrieve;
  if (!r) return null;
  if (!r.enabled) return "Retrieve off";
  return `Retrieve k=${r.k} · ${r.datasetIds.length} dataset(s)`;
});

const memoryLine = computed(() => {
  const m = props.manifest.competenceProgramDetail?.memory;
  if (!m?.sessionId) return null;
  const read = m.readKeys.join(", ") || "—";
  const write = m.writeKeys.join(", ") || "—";
  return `Memory session · read [${read}] · write [${write}]`;
});

const judgeLine = computed(() => {
  const j = props.manifest.llmJudgePriorTurn;
  if (!j) return null;
  return `Prior judge (turn ${j.turnIndex}): ${j.verdict} · grounded ${j.grounded} — ${j.rationale}`;
});

const owmLine = computed(() => {
  const c = props.manifest.owmCommit;
  if (!c) return null;
  if (!c.committed) {
    return c.blockReason ? `OWM blocked: ${c.blockReason}` : "OWM not committed";
  }
  return `OWM turn ${c.turnIndex ?? "?"} · ${c.todoCount} todo(s) · ${c.ledgerEventsThisTurn} ledger event(s) this turn`;
});
</script>

<template>
  <div class="m-0 mt-2 border-t border-surface pt-2 text-xs dark:border-surface-600">
    <button
      type="button"
      class="flex w-full items-center gap-1 text-left text-muted-color hover:text-color"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span class="shrink-0" aria-hidden="true">{{ open ? "▾" : "▸" }}</span>
      <span>
        Cognition offload
        <template v-if="manifest.p3ViaMcp"> · P3 via MCP</template>
      </span>
    </button>
    <ul v-show="open" class="mt-2 list-none space-y-1 pl-4 text-muted-color">
      <li>
        Planes {{ manifest.planesActive.join("+") }}
        <template v-if="manifest.competenceProgram">
          · {{ manifest.competenceProgram.intent }}
          ({{ manifest.competenceProgram.compiler }})
        </template>
      </li>
      <li v-if="retrieveLine">{{ retrieveLine }}</li>
      <li v-if="memoryLine">{{ memoryLine }}</li>
      <li v-if="judgeLine" class="text-amber-700 dark:text-amber-400">
        {{ judgeLine }}
      </li>
      <li v-if="owmLine">{{ owmLine }}</li>
      <li v-if="manifest.ragHitCount != null">
        RAG hits: {{ manifest.ragHitCount }}
      </li>
      <li v-if="manifest.toolRoundCount != null">
        Tool rounds: {{ manifest.toolRoundCount }}
      </li>
      <li v-if="manifest.owmCommit?.episodicSnapshotStored">
        Episodic snapshot from this reply saved for turn
        {{ manifest.owmCommit.turnIndex }}
        <template v-if="manifest.owmCommit.episodicProjection">
          (projection: {{ manifest.owmCommit.episodicProjection }})
        </template>
      </li>
    </ul>
  </div>
</template>