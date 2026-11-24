# Tech stack (planned)

> **Status:** Decisions for Phase 1 scaffold — no `package.json` yet.

## Web — `apps/web`

| Layer | Choice |
|-------|--------|
| Framework | Vue 3 (Composition API, `<script setup>`) |
| Build | Vite |
| Language | TypeScript |
| UI | PrimeVue 4.x |
| Styling | Tailwind CSS 3.x |
| Router | Vue Router |
| HTTP | `fetch` + SSE for chat |
| State | Pinia (when needed) |

**PrimeVue + Tailwind:** Prefer unstyled or Lara preset with Tailwind layout utilities; define pass-through tokens in one theme file.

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
| LLM | **`llm` service** — llama.cpp CUDA image, OpenAI `/v1` |
| Chroma | **`chroma` service** + named volume |
| API / Web | **`api` + `web` services** — Node builds |
| Models | GGUF bind-mount `data/models/` |
| Config | `runtime/compose/.env` + Runtime settings UI |
| Host | Windows browser → `localhost:4100`; GPU via NVIDIA Container Toolkit |

See [`inference-runtime.md`](inference-runtime.md), [`dev-environments.md`](dev-environments.md), [`docker-wsl-setup.md`](docker-wsl-setup.md).

## Vector + embed

- Chroma via **embedded** HTTP (supervisor-started)
- Embeddings via **embedded** llama-server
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