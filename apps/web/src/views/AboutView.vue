<script setup lang="ts">
import { onMounted } from "vue";
import { useRouter } from "vue-router";
import {
  faCircleInfo,
  faComments,
  faFlask,
  faPlug,
  faServer,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import Button from "primevue/button";
import Card from "primevue/card";
import EcanDualGoalsCards from "@/components/EcanDualGoalsCards.vue";
import { useAppCapabilities } from "@/composables/useAppCapabilities";
import { ECAN_FRAMEWORK_URL } from "@/lib/ecan-zenodo";

const router = useRouter();
const { capabilities, loadCapabilities } = useAppCapabilities();

onMounted(() => {
  void loadCapabilities();
});

function nav(to: { name: string }) {
  void router.push(to);
}
</script>

<template>
  <div class="max-w-7xl space-y-8 pb-8">
    <header
      class="rounded-border border border-surface bg-surface-0 p-6 dark:border-surface-700 dark:bg-surface-900 md:p-8"
    >
      <div class="flex items-start gap-4">
        <div
          class="flex h-14 w-14 shrink-0 items-center justify-center rounded-border bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <FaIcon :icon="faCircleInfo" class="text-3xl" />
        </div>
        <div class="min-w-0 space-y-3">
          <h1 class="m-0 text-2xl font-semibold text-color md:text-3xl">About Big Brain</h1>
          <p class="m-0 text-base leading-relaxed text-muted-color">
            Big Brain is a local companion app: chat with an agent you configure, grow its knowledge
            through
            <span class="text-color">Acquire → Ingest</span>
            (you approve before indexing), and enable MCP tools per chat tab. Built for private use
            with an OpenAI-compatible local chat model.
          </p>
          <p class="m-0 text-base leading-relaxed text-muted-color">
            It is also the open
            <span class="font-medium text-color">ECAN reference application</span>
            — patterns for efficient, policy-aware agent turns live here so you can try them, measure
            them, and compare against replaying full chat history.
          </p>
        </div>
      </div>
    </header>

    <section
      v-if="capabilities?.ecan.visible"
      aria-labelledby="about-ecan-heading"
      class="space-y-4"
    >
      <h2 id="about-ecan-heading" class="m-0 text-lg font-semibold text-color">
        ECAN in this app
      </h2>
      <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
        <template #title>
          <span class="flex items-center gap-2">
            <FaIcon :icon="faFlask" class="bb-menu-fa-icon text-primary" aria-hidden="true" />
            Reference stack
          </span>
        </template>
        <template #content>
          <p class="m-0 text-sm leading-relaxed text-muted-color">
            With ECAN reference mode on, each turn can compile retrieval and tools, run policy
            checks, execute, then commit session memory (checkpoints, todos, ledger) instead of
            stuffing every prior message back into the prompt. Chat shows a short cognition summary;
            ECAN lab holds reports, sessions, and turn trace.
          </p>
          <EcanDualGoalsCards class="mt-4" />
          <ul class="m-0 mt-4 list-disc space-y-1 pl-5 text-sm text-muted-color">
            <li>Savings chips compare ECAN prefills to a full-history baseline.</li>
            <li>Large tool results can offload to the ledger with a compact pointer in-prompt.</li>
            <li>Benchmark arms in chat (when enabled) compare projection strategies side by side.</li>
          </ul>
          <div class="mt-4 flex flex-wrap items-center gap-3">
            <a
              :href="ECAN_FRAMEWORK_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-9 items-center justify-center rounded-border border border-surface-200 bg-surface-0 px-3 text-sm font-medium text-primary no-underline transition-colors hover:bg-surface-100 dark:border-surface-600 dark:bg-surface-900 dark:hover:bg-surface-800"
            >
              ECAN framework
            </a>
            <Button
              label="ECAN lab"
              severity="secondary"
              size="small"
              outlined
              @click="nav({ name: 'ecan-configure' })"
            />
          </div>
        </template>
      </Card>
    </section>

    <section aria-labelledby="about-product-heading" class="space-y-4">
      <h2 id="about-product-heading" class="m-0 text-lg font-semibold text-color">
        Product surfaces
      </h2>
      <div class="grid gap-4 sm:grid-cols-2">
        <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
          <template #title>
            <span class="flex items-center gap-2">
              <FaIcon :icon="faComments" class="bb-menu-fa-icon text-primary" aria-hidden="true" />
              Chat
            </span>
          </template>
          <template #content>
            <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
              <li>Streaming replies from your local chat model.</li>
              <li>
                <span class="text-color">Knowledge</span> — which datasets to retrieve from, per tab.
              </li>
              <li>
                <span class="text-color">Tools</span> — which MCP servers may run; tool activity
                appears before the final answer.
              </li>
              <li>Session todos for the current tab when that MCP is enabled.</li>
            </ul>
            <Button
              label="Open Chat"
              severity="secondary"
              size="small"
              outlined
              class="mt-4"
              @click="nav({ name: 'chat' })"
            />
          </template>
        </Card>

        <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
          <template #title>
            <span class="flex items-center gap-2">
              <FaIcon :icon="faPlug" class="bb-menu-fa-icon text-primary" aria-hidden="true" />
              MCP tools
            </span>
          </template>
          <template #content>
            <p class="m-0 mb-3 text-sm text-muted-color">
              Tools run on the Big Brain server and are toggled per chat tab. Shipped presets include:
            </p>
            <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
              <li>Filesystem (read-only under your data folder)</li>
              <li>SQLite (app metadata), URL fetch</li>
              <li>Session todos, session delegation, neural memory (session ledger / checkpoints)</li>
            </ul>
            <Button
              label="Tools & MCP"
              severity="secondary"
              size="small"
              outlined
              class="mt-4"
              @click="nav({ name: 'mcp-servers' })"
            />
          </template>
        </Card>

        <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
          <template #title>
            <span class="flex items-center gap-2">
              <FaIcon
                :icon="faWandMagicSparkles"
                class="bb-menu-fa-icon text-primary"
                aria-hidden="true"
              />
              Grow brain
            </span>
          </template>
          <template #content>
            <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
              <li>
                Acquire files, URLs, feeds, git archives, API snapshots, or SQLite table extracts.
              </li>
              <li>Preview and approve parse/chunk settings before anything is embedded.</li>
              <li>Attach datasets to the companion so chat can retrieve them.</li>
            </ul>
            <div class="mt-4 flex flex-wrap gap-2">
              <Button
                label="Acquire"
                severity="secondary"
                size="small"
                outlined
                @click="nav({ name: 'grow-acquire' })"
              />
              <Button
                label="Ingest"
                severity="secondary"
                size="small"
                outlined
                @click="nav({ name: 'grow-ingest' })"
              />
            </div>
          </template>
        </Card>

        <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
          <template #title>
            <span class="flex items-center gap-2">
              <FaIcon :icon="faServer" class="bb-menu-fa-icon text-primary" aria-hidden="true" />
              Runtime
            </span>
          </template>
          <template #content>
            <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
              <li>Local stack: chat model, embeddings, and vector index.</li>
              <li>Check health, start/stop the chat model, and verify manifests.</li>
              <li>
                Packaged UI is commonly at
                <code class="text-xs">localhost:4100</code>.
              </li>
            </ul>
            <Button
              label="Runtime"
              severity="secondary"
              size="small"
              outlined
              class="mt-4"
              @click="nav({ name: 'runtime' })"
            />
          </template>
        </Card>
      </div>
    </section>

    <section aria-labelledby="about-docs-heading" class="space-y-4">
      <h2 id="about-docs-heading" class="m-0 text-lg font-semibold text-color">Learn more</h2>
      <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
        <template #content>
          <ul class="m-0 list-disc space-y-2 pl-5 text-sm text-muted-color">
            <li>
              <a
                :href="ECAN_FRAMEWORK_URL"
                target="_blank"
                rel="noopener noreferrer"
                class="text-primary no-underline hover:underline"
                >ECAN framework specification</a
              >
              (persistent DOI for the current series).
            </li>
            <li v-if="capabilities?.ecan.visible">
              In-app ECAN lab: Configuration, Reports, Sessions, Turn trace, Catalog.
            </li>
            <li>Configure → Agent, Personality, and Runtime for companion setup and model health.</li>
          </ul>
        </template>
      </Card>
    </section>
  </div>
</template>
