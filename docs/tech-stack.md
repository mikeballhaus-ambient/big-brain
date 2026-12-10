# Tech stack (v1)

> **Status:** Locked for the shipped Big Brain / ECAN reference app.

## Web — `apps/web`

| Layer | Choice |
|-------|--------|
| Framework | Vue 3 (Composition API, `<script setup>`) |
| Build | Vite |
| Language | TypeScript |
| UI | PrimeVue 4.x |
| Icons | Font Awesome 6 (SVG) |
| Styling | Tailwind CSS 4.x + `tailwindcss-primeui` |
| Router | Vue Router |
| HTTP | `fetch` + **SSE** for chat + **WebSocket** for runtime/jobs |
| Monorepo | npm workspaces under repo root |

## API — `apps/api`

| Layer | Choice |
|-------|--------|
| Runtime | Node 22+ |
| Framework | **Fastify** |
| Language | TypeScript |
| Validation | Zod (`packages/shared`, `@ecan-framework/core`) |
| DB | better-sqlite3 (`DATA_DIR/db`) |
| Jobs | In-process ingest queue (dev / v1) |

## Shared — `packages/shared` + `@ecan-framework/core`

- **`@ecan-framework/core` / `@ecan-framework/node` (`^0.2.0`)** — published framework packages from npm ([ecan-framework](https://github.com/mikeballhaus-ambient/ecan-framework))
- **`packages/shared` (`@big-brain/shared`)** — product Zod schemas, MCP/voice defaults; re-exports `@ecan-framework/core`

## Embedded runtime (Docker Compose)

| Piece | Choice |
|-------|--------|
| Orchestration | `runtime/compose/` (`--profile app`) |
| Chat LLM | **`llm-chat`** — vLLM OpenAI `/v1` (`:8081`) |
| Embed LLM | **`llm-embed`** — vLLM embeddings (`:8082`) |
| Vectors | **`chroma`** + named volume `bb-chroma` |
| HF weights | Named volume `bb-hf-cache` |
| Packaged UI | `web` at **localhost:4100**; Vite dev **:5174** → API **:4101** |

See [`inference-runtime.md`](inference-runtime.md), [`devcontainer.md`](devcontainer.md), [`docker-wsl-setup.md`](docker-wsl-setup.md).

## Dev tooling

- TypeScript project references via workspaces
- Golden scripts: `npm run eval:rag`, `eval:ecan`, `eval:ncp`
- SSRF / extract unit scripts under `scripts/`
