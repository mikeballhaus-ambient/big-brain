# AGENTS.md — Big Brain

Rules when the Cursor workspace root is **`big-brain/`** (this repository).

## Non-negotiable

1. **Node/npm only in this repo root** — when nested under `LLM_Workspace/`, do not run npm from the parent root.
2. **Session bootstrap** — read [`plans/cursor-session-handoff.md`](plans/cursor-session-handoff.md); full index [`plans/documentation-map.md`](plans/documentation-map.md).
3. **Phase 0 docs are complete** — Phase 1 starts with [`plans/phase-1-scaffold.md`](plans/phase-1-scaffold.md); update `docs/` / `design/` when behavior changes.
4. **Ingestion is user-approved** — no auto-index from model suggestions without an explicit **Approve & ingest** step (see `design/ingestion-wizard.md`).
5. **URL fetch** — SSRF controls from `docs/security.md` are required before any fetch code ships.
6. **THE-LAB promotion** — shared provider/RAG modules should be portable; avoid hard coupling to THE-LAB until an explicit promote task.
7. **Parent git** — `LLM_Workspace` ignores this folder; commit only inside this repo’s `.git`.
8. **No in-process GPU training on Windows** — RAG/ingest in-app; SFT/LoRA only via documented WSL/Docker worker + weight import (`docs/training-and-fine-tune.md`).
9. **Dev Containers required** — developers **Reopen in Container** for Linux toolchain + tests; Compose runs from inside dev container. Not native Windows npm. See `docs/devcontainer.md`, `docs/dev-environments.md`.

## Intended stack (locked for v1 design)

- **Web:** Vue 3, Vite, TypeScript, PrimeVue, Tailwind CSS
- **API:** Node.js TypeScript (Fastify or Express — choose in Phase 1 scaffold)
- **Vector:** Chroma (dev) — abstract behind an interface for Qdrant later
- **Runtime:** Embedded Chroma + **`llm-chat`** / **`llm-embed`** (OpenAI `/v1`) in Compose (see `docs/inference-runtime.md`, `design/embed-runtime.md`)

## Commits

Only when the user asks. No force-push to `main`.

## When unsure

- Product scope → `docs/vision.md`, `docs/roadmap.md`, `plans/mvp-backlog.md` (Acquire H1 PDF, H2 REST API; SQLite joins parked)
- Ingestion copilot → `docs/ingestion-parse-assistant.md`, `design/ingestion-wizard.md`
- API shapes → `design/api-contracts.md`