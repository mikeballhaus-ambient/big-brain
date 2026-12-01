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
import { ECAN_FRAMEWORK_ZENODO_URL } from "@/lib/ecan-zenodo";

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
            A local companion: chat with an agent, attach knowledge datasets for retrieval, and
            extend each turn with MCP tools you enable. Knowledge grows through Grow brain → Acquire
            and Ingest; tools are wired under Configure → Tools &amp; MCP and toggled per chat tab.
          </p>
          <p class="m-0 text-base leading-relaxed text-muted-color">
            Optional
            <span class="font-medium text-color">ECAN reference mode</span>
            adds per-turn compile steps, policy checks, session checkpoints (with todos and ledger),
            lab reports, and a cognition summary under assistant messages when enabled.
          </p>
        </div>
      </div>
    </header>

    <section aria-labelledby="about-ecan-heading" class="space-y-4">
      <h2 id="about-ecan-heading" class="m-0 text-lg font-semibold text-color">
        ECAN (reference)
      </h2>
      <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
        <template #title>
          <span class="flex items-center gap-2">
            <FaIcon :icon="faFlask" class="bb-menu-fa-icon text-primary" aria-hidden="true" />
            Framework in this app
          </span>
        </template>
        <template #content>
          <p class="m-0 text-sm leading-relaxed text-muted-color">
            Retrieval, tools, and durable session state sit alongside the chat model—not inside an
            ever-growing prompt. You can inspect what was offloaded each turn in chat and in ECAN lab
            (sessions, reports, turn trace, catalog).
          </p>
          <EcanDualGoalsCards class="mt-4" />
          <ul class="m-0 mt-4 list-disc space-y-1 pl-5 text-sm text-muted-color">
            <li>Plane summary on assistant replies when reference mode is on.</li>
            <li>
              Lab benchmark arms compare full history vs session projection vs ECAN-on chat.
            </li>
            <li>
              In-repo guides:
              <code class="text-xs">docs/local-ecan-testing.md</code>,
              <code class="text-xs">docs/ecan-mapping.md</code>.
            </li>
          </ul>
          <div class="mt-4 flex flex-wrap items-center gap-3">
            <a
              :href="ECAN_FRAMEWORK_ZENODO_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-9 items-center justify-center rounded-border border border-surface-200 bg-surface-0 px-3 text-sm font-medium text-primary no-underline transition-colors hover:bg-surface-100 dark:border-surface-600 dark:bg-surface-900 dark:hover:bg-surface-800"
            >
              ECAN v1.1 whitepaper (Zenodo)
            </a>
            <Button
              v-if="capabilities?.ecan.visible"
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
              <li>
                Streaming chat against the embedded vLLM (Qwen3 Instruct) with optional RAG each
                turn.
              </li>
              <li>
                <span class="text-color">Knowledge for this chat</span> — datasets and retrieval per
                tab.
              </li>
              <li>
                <span class="text-color">Tools for this chat</span> — enabled MCP servers; tool
                activity before the final answer.
              </li>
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
              The API is the only MCP client. Recommended presets for new workspaces:
            </p>
            <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
              <li><span class="text-color">Time</span>, filesystem (read-only data), SQLite app DB, fetch URL.</li>
              <li>
                <span class="text-color">Neural memory</span> — seeded enabled; toggle per chat tab;
                session tools via the host API.
              </li>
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
              <FaIcon :icon="faServer" class="bb-menu-fa-icon text-primary" aria-hidden="true" />
              Runtime
            </span>
          </template>
          <template #content>
            <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
              <li>
                Docker Compose — Chroma, vLLM (chat + tools), optional packaged web at
                <code class="text-xs">localhost:4100</code>.
              </li>
              <li>
                Dev container: Vite <code class="text-xs">:5174</code>, API
                <code class="text-xs">:4101</code>; SQLite and files under
                <code class="text-xs">data/</code>.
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

        <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
          <template #title>
            <span class="flex items-center gap-2">
              <FaIcon
                :icon="faWandMagicSparkles"
                class="bb-menu-fa-icon text-primary"
                aria-hidden="true"
              />
              Grow brain &amp; stack
            </span>
          </template>
          <template #content>
            <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
              <li>
                Acquire: files, URLs, feeds, git snapshots — then user-approved ingest into Chroma.
              </li>
              <li>Vue 3 + PrimeVue + Tailwind; Node API (Fastify); OpenAI-compatible local LLM.</li>
            </ul>
            <div class="mt-4 flex flex-wrap gap-2">
              <Button
                label="Acquire"
                severity="secondary"
                size="small"
                outlined
                @click="nav({ name: 'grow-acquire' })"
              />
            </div>
          </template>
        </Card>
      </div>
    </section>

    <section aria-labelledby="about-docs-heading" class="space-y-4">
      <h2 id="about-docs-heading" class="m-0 text-lg font-semibold text-color">Repo docs</h2>
      <Card class="bb-card-titled shadow-none dark:border dark:border-surface-700">
        <template #content>
          <ul class="m-0 grid list-disc gap-x-8 gap-y-1 pl-5 text-sm text-muted-color sm:grid-cols-2">
            <li><code class="text-xs">docs/vision.md</code> — product</li>
            <li><code class="text-xs">docs/chat-and-rag.md</code> — RAG + MCP</li>
            <li><code class="text-xs">design/mcp-servers.md</code> — MCP design</li>
            <li><code class="text-xs">docs/devcontainer.md</code> — dev setup</li>
            <li><code class="text-xs">docs/architecture.md</code> — Compose</li>
            <li><code class="text-xs">docs/roadmap.md</code> — roadmap</li>
            <li><code class="text-xs">docs/ecan-mapping.md</code> — ECAN in-app</li>
            <li>
              <code class="text-xs">design/ecan/whitepaper.md</code> — draft; PDF on
              <a
                :href="ECAN_FRAMEWORK_ZENODO_URL"
                target="_blank"
                rel="noopener noreferrer"
                class="text-primary no-underline hover:underline"
                >Zenodo</a
              >.
            </li>
          </ul>
        </template>
      </Card>
    </section>
  </div>
</template>