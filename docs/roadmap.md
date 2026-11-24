# Product roadmap (docs-only)

High-level phases. Implementation tracker: [`../plans/mvp-backlog.md`](../plans/mvp-backlog.md).

## Phase 0 — Design ✅

Charter, architecture, stepped configuration, Docker/WSL runtime, compound knowledge rules. **No application code.**

Exit: [`../plans/phase-0-design.md`](../plans/phase-0-design.md)

## Phase 1 — Scaffold (next)

- Docker Compose: `api`, `web`, `chroma`, `llm` (stub or real)
- Vue shell + Fastify health + `/runtime/status`
- Workspaces + Dockerfiles
- WSL clone + [`docker-wsl-setup.md`](docker-wsl-setup.md)

Exit: [`../plans/phase-1-scaffold.md`](../plans/phase-1-scaffold.md)

## Phase 2 — Chat + RAG core

- Agent/dataset CRUD, SQLite
- Ingest pipeline (deterministic chunk + embed)
- Multi-dataset retrieval
- Chat SSE + sources panel

## Phase 3 — Grow brain UX

- `/grow` wizard pillars 1–2 (file + URL)
- Parse assist + preview + approve
- Additive attach to agent
- Onboarding first-run

## Phase 4 — Train pillar + ops

- Export SFT JSONL; `compose --profile train`
- Runtime model import UI
- Re-ingest versioning; eval smoke tests
- `compose.dev.yml` hot reload

## Phase 5 — Hardening (future)

- Auth / multi-user
- Shallow crawl
- THE-LAB module promotion