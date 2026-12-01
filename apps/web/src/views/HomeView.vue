<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { useAppCapabilities } from "@/composables/useAppCapabilities";
import { ECAN_FRAMEWORK_ZENODO_URL } from "@/lib/ecan-zenodo";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faBrain,
  faBook,
  faChartLine,
  faCloudArrowDown,
  faComments,
  faDatabase,
  faGear,
  faLayerGroup,
  faMasksTheater,
  faPlug,
  faRoute,
  faServer,
  faSliders,
  faTimeline,
  faUserGear,
  faWandMagicSparkles,
  faFlask,
} from "@fortawesome/free-solid-svg-icons";
import Button from "primevue/button";
import Card from "primevue/card";
import EcanDualGoalsCards from "@/components/EcanDualGoalsCards.vue";

const router = useRouter();
const { capabilities, loadCapabilities } = useAppCapabilities();

onMounted(() => {
  void loadCapabilities();
});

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

const ecanLabSection: SectionCard = {
  title: "ECAN lab",
  icon: faFlask,
  blurb:
    "Explore the reference implementation of ECAN—externalized cognition across retrieval, tools, working memory (OWM), and assurance gates.",
  bullets: [
    "Configuration, NCP reports, OWM sessions (checkpoints, todos, ledger)",
    "Turn trace and signed MCP competence catalog",
    "NCP benchmark arms in chat when lab mode is on",
  ],
  links: [
    { label: "Configuration", to: { name: "ecan-configure" }, icon: faSliders },
    { label: "Reports", to: { name: "ecan-reports" }, icon: faChartLine },
    { label: "Sessions", to: { name: "ecan-sessions" }, icon: faTimeline },
    { label: "Turn trace", to: { name: "ecan-turns" }, icon: faRoute },
    { label: "Catalog", to: { name: "ecan-catalog" }, icon: faBook },
    {
      label: "Program templates",
      to: { name: "ecan-catalog", query: { tab: "templates" } },
      icon: faLayerGroup,
    },
  ],
};

const baseSections: SectionCard[] = [
  {
    title: "Chat",
    icon: faComments,
    blurb: "Talk to your companion. Answers can use whatever knowledge you have indexed—grounded in your data, not generic web guesses.",
    bullets: [
      "Streaming replies with session history",
      "Knowledge and MCP toggles side by side—per chat tab",
      "RAG from datasets plus tool calls (time, data files, SQLite, URL fetch)",
      "Optional trained personality for tone and pacing",
      "ECAN reference (when enabled): competence program, plane manifest, OWM commits per turn",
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
      "Shape who the agent is, how it sounds, where its knowledge lives, which MCP tools new chats start with, and how the embedded LLM runs.",
    bullets: [
      "Agent: instructions, datasets, default MCP servers for new tabs",
      "Tools & MCP: add, test, and enable servers (stdio or HTTP)",
      "Personality: custom voices (describe, dataset, train, install)",
      "Datasets: list, detail, and management outside the grow flow",
      "Runtime: start/stop LLM, verify models, Chroma health",
    ],
    links: [
      { label: "Agent", to: { name: "agent" }, icon: faUserGear },
      { label: "Tools & MCP", to: { name: "mcp-servers" }, icon: faPlug },
      { label: "Personality", to: { name: "personality" }, icon: faMasksTheater },
      { label: "Datasets", to: { name: "datasets" }, icon: faDatabase },
      { label: "Runtime", to: { name: "runtime" }, icon: faServer },
    ],
  },
];

const sections = computed(() => {
  if (capabilities.value?.ecan.visible) {
    return [...baseSections.slice(0, 2), ecanLabSection, ...baseSections.slice(2)];
  }
  return baseSections;
});

function go(to: { name: string }) {
  void router.push(to);
}
</script>

<template>
  <div class="max-w-7xl space-y-10 pb-8">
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
          <p class="m-0 mt-4 text-base leading-relaxed text-muted-color">
            <span class="font-medium text-color">ECAN</span>
            — Externalized Cognition Attention Network — powers the optional reference stack. Each turn
            follows the Competence Compiler Pattern: compile retrieval and tools, run policy gates,
            execute, then commit durable state in
            <abbr title="Offloaded Working Memory" class="no-underline">OWM</abbr>
            instead of endlessly inflating chat history.
          </p>
          <EcanDualGoalsCards class="mt-4" />
          <div class="mt-5 flex flex-wrap items-center gap-3">
            <Button label="Start chatting" @click="go({ name: 'chat' })" />
            <a
              :href="ECAN_FRAMEWORK_ZENODO_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-10 items-center justify-center rounded-border border border-surface-200 bg-surface-0 px-3 text-sm font-medium text-primary no-underline transition-colors hover:bg-surface-100 dark:border-surface-600 dark:bg-surface-900 dark:hover:bg-surface-800"
            >
              ECAN v1.1 whitepaper (Zenodo)
            </a>
          </div>
        </div>
      </div>
    </header>

    <section aria-labelledby="home-sections-heading">
      <h2 id="home-sections-heading" class="m-0 mb-4 text-lg font-semibold text-color">
        What each area does
      </h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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