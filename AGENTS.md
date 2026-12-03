# AGENTS.md — Big Brain

Rules when the Cursor workspace root is this repository.

## Non-negotiable

1. **Node/npm only at this repo root** — do not run product npm from a parent meta-workspace.
2. **Session bootstrap** — read [`plans/cursor-session-handoff.md`](plans/cursor-session-handoff.md); full index [`plans/documentation-map.md`](plans/documentation-map.md).
3. **Design before behavior drift** — v1 is shipped; update `docs/` / `design/` when product behavior changes.
4. **Ingestion is user-approved** — no auto-index from model suggestions without **Approve & ingest** (`design/ingestion-wizard.md`).
5. **URL fetch** — SSRF controls from `docs/security.md` are required for any fetch path.
6. **Training** — no in-process GPU SFT on Windows hosts; use documented Compose train profile (`docs/training-and-fine-tune.md`).
7. **Dev Containers required** — **Reopen in Container** for Linux toolchain; Compose from inside the container (`docs/devcontainer.md`).
8. **Commits** — only when the user asks; no force-push to `main`.

## Stack (locked)

- **Web:** Vue 3, Vite, TypeScript, PrimeVue, Tailwind CSS
- **API:** Node.js TypeScript (**Fastify**) + Zod
- **Vector:** Chroma (dev) — interface allows Qdrant later
- **Runtime:** Compose **`llm-chat`** / **`llm-embed`** (OpenAI `/v1`) + Chroma (`docs/inference-runtime.md`)

## When unsure

- Product scope → `docs/vision.md`, `docs/roadmap.md`, `plans/mvp-backlog.md`
- Ingestion → `docs/ingestion-parse-assistant.md`, `design/ingestion-wizard.md`
- API shapes → `design/api-contracts.md`
- ECAN framework → `design/ecan/ecan-framework-specification-v1.1.md`
- ECAN packages / dual-repo end state → `plans/ecan-package-segregation.md` (`@ecan-framework/core`, `@ecan-framework/node`)
