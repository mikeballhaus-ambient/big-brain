<script setup lang="ts">
import { useRouter } from "vue-router";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faBrain,
  faCloudArrowDown,
  faComments,
  faDatabase,
  faGear,
  faLayerGroup,
  faMasksTheater,
  faPlug,
  faServer,
  faSliders,
  faUserGear,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import Button from "primevue/button";
import Card from "primevue/card";

const router = useRouter();

type SectionLink = {
  label: string;
  to: { name: string };
  icon?: IconDefinition;
};

type SectionCard = {
  title: string;
  icon: IconDefinition;
  blurb: string;
  bullets: string[];
  links: SectionLink[];
};

const sections: SectionCard[] = [
  {
    title: "Chat",
    icon: faComments,
    blurb: "Talk to your companion. Answers can use whatever knowledge you have indexed—grounded in your data, not generic web guesses.",
    bullets: [
      "Streaming replies with session history",
      "Knowledge and MCP toggles side by side—per chat tab",
      "RAG from datasets plus tool calls (time, data files, SQLite, URL fetch)",
      "Optional trained personality for tone and pacing",
    ],
    links: [{ label: "Go to Chat", to: { name: "chat" } }],
  },
  {
    title: "Grow brain",
    icon: faWandMagicSparkles,
    blurb: "Add knowledge in two steps: bring sources in, then approve ingestion so vectors land in Chroma.",
    bullets: [
      "Files and URLs into datasets you manage",
      "Ingestion copilot suggests chunking; you approve before embed",
      "Multiple datasets compound on one agent over time",
    ],
    links: [
      { label: "Acquire", to: { name: "grow-acquire" }, icon: faCloudArrowDown },
      { label: "Ingest", to: { name: "grow-ingest" }, icon: faLayerGroup },
    ],
  },
  {
    title: "Configure",
    icon: faGear,
    blurb:
      "Shape who the agent is, how it sounds, where its knowledge lives, and which MCP tools new chats start with.",
    bullets: [
      "Agent: instructions, datasets, default MCP servers for new tabs",
      "Tools & MCP: add, test, and enable servers (stdio or HTTP)",
      "Personality: custom voices (describe, dataset, train, install)",
      "Datasets: list, detail, and management outside the grow flow",
    ],
    links: [
      { label: "Agent", to: { name: "agent" }, icon: faUserGear },
      { label: "Tools & MCP", to: { name: "mcp-servers" }, icon: faPlug },
      { label: "Personality", to: { name: "personality" }, icon: faMasksTheater },
      { label: "Datasets", to: { name: "datasets" }, icon: faDatabase },
    ],
  },
  {
    title: "Settings",
    icon: faSliders,
    blurb: "Run the embedded stack locally: language model, vector store, and GPU-related options.",
    bullets: [
      "Start, stop, or restart the LLM service",
      "Verify models and merged voice weights",
      "See capability hints when GPU training is unavailable",
    ],
    links: [{ label: "Runtime", to: { name: "runtime" }, icon: faServer }],
  },
];

function go(to: { name: string }) {
  void router.push(to);
}
</script>

<template>
  <div class="max-w-3xl space-y-10 pb-8">
    <header class="space-y-4 rounded-border border border-surface bg-surface-0 p-6 dark:border-surface-700 dark:bg-surface-900 md:p-8">
      <div class="flex items-start gap-4">
        <div
          class="flex h-14 w-14 shrink-0 items-center justify-center rounded-border bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <FaIcon :icon="faBrain" class="text-3xl" />
        </div>
        <div class="min-w-0 space-y-3">
          <h1 class="m-0 text-2xl font-semibold text-color md:text-3xl">Big Brain</h1>
          <p class="m-0 text-base leading-relaxed text-muted-color">
            A companion app for chatting with an agent you configure yourself. Index knowledge with
            Acquire and Ingest, then ask questions grounded in your datasets—or let the agent use
            MCP tools to inspect your data folder, query app metadata, check the time, or fetch a
            live page when that helps. One agent, compounding knowledge, optional personality.
          </p>
          <Button label="Start chatting" class="mt-5" @click="go({ name: 'chat' })" />
        </div>
      </div>
    </header>

    <section aria-labelledby="home-sections-heading">
      <h2 id="home-sections-heading" class="m-0 mb-4 text-lg font-semibold text-color">
        What each area does
      </h2>
      <div class="grid gap-4 md:grid-cols-2">
        <Card
          v-for="section in sections"
          :key="section.title"
          class="shadow-none dark:border dark:border-surface-700"
        >
          <template #title>
            <span class="flex items-center gap-2">
              <FaIcon :icon="section.icon" class="bb-menu-fa-icon text-primary" aria-hidden="true" />
              {{ section.title }}
            </span>
          </template>
          <template #content>
            <p class="m-0 text-sm leading-relaxed text-muted-color">
              {{ section.blurb }}
            </p>
            <ul class="mb-4 mt-3 list-disc space-y-1 pl-5 text-sm text-muted-color">
              <li v-for="(b, i) in section.bullets" :key="i">{{ b }}</li>
            </ul>
            <div class="flex flex-wrap gap-2">
              <Button
                v-for="link in section.links"
                :key="link.label"
                :label="link.label"
                severity="secondary"
                size="small"
                outlined
                @click="go(link.to)"
              >
                <template v-if="link.icon" #icon>
                  <FaIcon :icon="link.icon" class="bb-menu-fa-icon" />
                </template>
              </Button>
            </div>
          </template>
        </Card>
      </div>
    </section>
  </div>
</template>