# Tech stack (planned)

> **Status:** Decisions for Phase 1 scaffold — no `package.json` yet.

## Web — `apps/web`

| Layer | Choice |
|-------|--------|
| Framework | Vue 3 (Composition API, `<script setup>`) |
| Build | Vite |
| Language | TypeScript |
| UI | PrimeVue 4.x |
| Icons | Font Awesome 6 (SVG, `@fortawesome/vue-fontawesome`; register in `apps/web/src/icons/registry.ts`) |
| Styling | Tailwind CSS 4.x + `tailwindcss-primeui` |
| Router | Vue Router |
| HTTP | `fetch` + **SSE** for chat tokens + **WebSocket** (`/api/v1/ws`) for runtime/jobs/train |
| State | Pinia (when needed) |

**PrimeVue + Tailwind:** Aura styled mode with official `tailwindcss-primeui` plugin; custom preset `apps/web/src/theme/preset.ts` maps **dark** surfaces to **slate** (light already slate); semantic utilities (`text-muted-color`, `bg-surface-*`, `border-surface`); `cssLayer` order `theme, base, primevue`; dark via `.bb-dark` + `@custom-variant dark` in `apps/web/src/assets/main.css`. Use PrimeVue components for surfaces (Card, Message, PanelMenu, etc.); Tailwind for layout spacing only.

## API — `apps/api`

| Layer | Choice (pick at scaffold) |
|-------|---------------------------|
| Runtime | Node 20+ |
| Framework | **Fastify** (preferred) or Express |
| Language | TypeScript |
| Validation | Zod |
| Jobs | BullMQ + Redis (Phase 2) or in-process queue (dev MVP) |
| DB | better-sqlite3 (dev) |

## Shared — `packages/shared`

- Zod schemas mirroring `data-model.md`
- Provider client types
- ParseProfile JSON schema

## Embedded runtime (Docker on WSL2)

| Piece | Choice |
|-------|--------|
| Orchestration | **Docker Compose** from WSL2 (`runtime/compose/`) |
| Chat LLM | **`llm-chat`** — vLLM OpenAI `/v1` (:8081) |
| Embed LLM | **`llm-embed`** — vLLM embeddings (:8082) |
| Chroma | **`chroma` service** + named volume |
| API / Web | **`api` + `web` services** — Node builds |
| Models | HF cache volume `bb-hf-cache` + `data/models/` (LoRA, artifacts) |
| Config | `runtime/compose/.env` + Runtime settings UI |
| Host | Windows browser → `localhost:4100`; GPU via NVIDIA Container Toolkit |

See [`inference-runtime.md`](inference-runtime.md), [`dev-environments.md`](dev-environments.md), [`docker-wsl-setup.md`](docker-wsl-setup.md).

## Vector + embed

- Chroma via **embedded** HTTP (supervisor-started)
- Embeddings via **`llm-embed`** (or CPU MiniLM when `RAG_EMBED_LOCAL=1`)
- `VectorStore` interface if Qdrant ever needed

## Dev tooling

- ESLint + Prettier (align with THE-LAB if promoting later)
- Vitest for packages; API integration tests with test Chroma

## Open decisions

| # | Question | Default if no answer |
|---|----------|----------------------|
| 1 | Monorepo tool | npm workspaces under `big-brain/` |
| 2 | API framework | Fastify |
| 3 | Redis for jobs in dev | In-process queue first |
| 4 | LLM host | **Embedded llama-server** (not LM Studio) |
| 5 | Chroma | **Supervisor-spawned** (not manual CLI) |
| 6 | Deployment | **Docker Compose on WSL2** (locked) |