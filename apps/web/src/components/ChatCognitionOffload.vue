<script setup lang="ts">
import { computed } from "vue";
import type { PlaneManifest } from "@big-brain/shared";
import ChatMetaDisclosure from "@/components/ChatMetaDisclosure.vue";

const props = defineProps<{
  manifest: PlaneManifest;
}>();

const suffix = computed(() =>
  props.manifest.p3ViaMcp ? "Via tools" : undefined,
);

type CognitionRow = {
  label: string;
  value: string;
  warn?: boolean;
};

const rows = computed((): CognitionRow[] => {
  const m = props.manifest;
  const out: CognitionRow[] = [];

  let planes = m.planesActive.join(" + ");
  if (m.competenceProgram) {
    planes += ` · ${m.competenceProgram.intent} (${m.competenceProgram.compiler})`;
  }
  out.push({ label: "Planes", value: planes });

  const r = m.competenceProgramDetail?.retrieve;
  if (r) {
    out.push({
      label: "Retrieve",
      value: r.enabled
        ? `k=${r.k} · ${r.datasetIds.length} dataset(s)`
        : "Off",
    });
  }

  const mem = m.competenceProgramDetail?.memory;
  if (mem?.sessionId) {
    const read = mem.readKeys.join(", ") || "—";
    const write = mem.writeKeys.join(", ") || "—";
    out.push({
      label: "Memory",
      value: `read [${read}] · write [${write}]`,
    });
  }

  const j = m.llmJudgePriorTurn;
  if (j) {
    out.push({
      label: "Prior judge",
      value: `turn ${j.turnIndex}: ${j.verdict} · grounded ${j.grounded} — ${j.rationale}`,
      warn: true,
    });
  }

  const c = m.owmCommit;
  if (c) {
    if (!c.committed) {
      out.push({
        label: "Session memory",
        value: c.blockReason ? `Blocked — ${c.blockReason}` : "Not committed",
        warn: true,
      });
    } else {
      out.push({
        label: "Session memory",
        value: `turn ${c.turnIndex ?? "?"} · ${c.todoCount} todo(s) · ${c.ledgerEventsThisTurn} ledger event(s)`,
      });
    }
  }

  if (m.ragHitCount != null) {
    out.push({ label: "RAG hits", value: String(m.ragHitCount) });
  }
  if (m.toolRoundCount != null) {
    out.push({ label: "Tool rounds", value: String(m.toolRoundCount) });
  }

  if (m.owmCommit?.episodicSnapshotStored) {
    let ep = `Saved for turn ${m.owmCommit.turnIndex ?? "?"}`;
    if (m.owmCommit.episodicProjection) {
      ep += ` · projection ${m.owmCommit.episodicProjection}`;
    }
    out.push({ label: "Episodic", value: ep });
  }

  return out;
});
</script>

<template>
  <ChatMetaDisclosure
    show-label="Show cognition offload"
    hide-label="Hide cognition offload"
    :suffix="suffix"
    max-panel-class="max-h-80"
    :pre-wrap="false"
  >
    <dl class="m-0 space-y-2">
      <div
        v-for="(row, i) in rows"
        :key="i"
        class="grid grid-cols-[minmax(5.5rem,7.5rem)_1fr] gap-x-3 gap-y-0.5 sm:grid-cols-[7.5rem_1fr]"
      >
        <dt class="m-0 font-medium text-muted-color">
          {{ row.label }}
        </dt>
        <dd
          class="m-0 break-words"
          :class="row.warn ? 'text-amber-700 dark:text-amber-400' : 'text-color'"
        >
          {{ row.value }}
        </dd>
      </div>
    </dl>
  </ChatMetaDisclosure>
</template>