<script setup lang="ts">
import { useRouter } from "vue-router";
import Button from "primevue/button";
import Card from "primevue/card";

const router = useRouter();
</script>

<template>
  <div class="max-w-3xl space-y-4">
    <h1 class="mb-4 mt-0 text-xl font-semibold text-color">About Big Brain</h1>

    <p class="mb-8 mt-0 text-sm leading-relaxed text-muted-color">
      A local companion: chat with an agent, attach knowledge datasets (RAG), and extend each turn
      with user-configured MCP tools. Knowledge grows through Acquire → Ingest; tools are wired in
      Configure → Tools &amp; MCP and toggled per chat tab.
    </p>

    <div class="space-y-4">
      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Chat</template>
        <template #content>
          <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
            <li>
              Streaming chat against the embedded vLLM (Qwen3 Instruct) with optional RAG each turn.
            </li>
            <li>
              <span class="text-color">Knowledge for this chat</span> — choose attached datasets
              and whether retrieval runs on this tab.
            </li>
            <li>
              <span class="text-color">Tools for this chat</span> — subset of enabled MCP servers;
              tool activity streams before the final answer.
            </li>
            <li>
              New tabs inherit default MCP servers from Configure → Agent unless you override them
              here.
            </li>
          </ul>
          <Button
            label="Open Chat"
            severity="secondary"
            text
            class="mt-3 px-0"
            @click="router.push({ name: 'chat' })"
          />
        </template>
      </Card>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>MCP tools</template>
        <template #content>
          <p class="m-0 mb-3 text-sm text-muted-color">
            The API is the only MCP client—stdio servers run on the API host; HTTP URLs pass SSRF
            checks. Recommended presets (enabled by default for new workspaces):
          </p>
          <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
            <li>
              <span class="text-color">Time</span> —
              <code class="text-xs">uvx mcp-server-time</code>
            </li>
            <li>
              <span class="text-color">Filesystem (data, read-only)</span> — inspect
              <code class="text-xs">data/</code>; suggest ingest steps; not a substitute for RAG.
            </li>
            <li>
              <span class="text-color">SQLite (app database)</span> —
              <code class="text-xs">npx mcp-server-sqlite-npx</code> on
              <code class="text-xs">data/db/big-brain.sqlite</code>
            </li>
            <li>
              <span class="text-color">Fetch (web URL)</span> —
              <code class="text-xs">uvx mcp-server-fetch</code> for one-off pages; use Acquire for
              indexed URL knowledge.
            </li>
          </ul>
          <Button
            label="Tools & MCP settings"
            severity="secondary"
            text
            class="mt-3 px-0"
            @click="router.push({ name: 'mcp-servers' })"
          />
        </template>
      </Card>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Runtime</template>
        <template #content>
          <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
            <li>
              Docker Compose — Chroma (vectors), vLLM (chat + tool calling), and optionally
              packaged <code class="text-xs">api</code> + <code class="text-xs">web</code> (
              <code class="text-xs">localhost:4100</code>).
            </li>
            <li>
              Daily dev — Dev Container + <code class="text-xs">npm run dev</code>: Vite on
              <code class="text-xs">:5174</code>, API on <code class="text-xs">:4101</code>; Compose
              still runs <code class="text-xs">chroma</code> + <code class="text-xs">llm</code> (
              Hermes tool parser flags for MCP in chat).
            </li>
            <li>SQLite + files under <code class="text-xs">data/</code>; embeddings via local MiniLM.</li>
          </ul>
          <Button
            label="Runtime status"
            severity="secondary"
            text
            class="mt-3 px-0"
            @click="router.push({ name: 'runtime' })"
          />
        </template>
      </Card>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Stack (v1)</template>
        <template #content>
          <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
            <li>Vue 3, PrimeVue, Tailwind, Vite</li>
            <li>Node API (Fastify), SQLite metadata, Chroma vector store</li>
            <li>
              OpenAI-compatible chat/embed against the embedded
              <code class="text-xs">llm</code> service; MCP via
              <code class="text-xs">@modelcontextprotocol/sdk</code>
            </li>
          </ul>
        </template>
      </Card>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Acquire</template>
        <template #content>
          <p class="m-0 text-sm text-muted-color">
            Files (text, PDF, Word), web URL, RSS/Atom feeds, GitHub repo snapshots, SQLite table
            dumps, REST JSON snapshots — then Ingest with user-approved chunking into Chroma.
          </p>
          <Button
            label="Grow brain"
            severity="secondary"
            text
            class="mt-3 px-0"
            @click="router.push({ name: 'grow-acquire' })"
          />
        </template>
      </Card>

      <Card class="shadow-none dark:border dark:border-surface-700">
        <template #title>Repo docs</template>
        <template #content>
          <ul class="m-0 list-disc space-y-1 pl-5 text-sm text-muted-color">
            <li><code class="text-xs">docs/vision.md</code> — product</li>
            <li><code class="text-xs">docs/chat-and-rag.md</code> — RAG + MCP in chat</li>
            <li><code class="text-xs">design/mcp-servers.md</code> — MCP design</li>
            <li><code class="text-xs">docs/devcontainer.md</code> — dev setup</li>
            <li><code class="text-xs">docs/architecture.md</code> — Compose topology</li>
            <li><code class="text-xs">docs/roadmap.md</code> — roadmap</li>
          </ul>
        </template>
      </Card>
    </div>
  </div>
</template>