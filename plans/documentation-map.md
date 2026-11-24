# Documentation map

**Purpose:** Full index for humans and agents. **Phase 0 handoff** — November 2026.

## Read this first (new agent session)

| Order | Document |
|-------|----------|
| 1 | [`cursor-session-handoff.md`](cursor-session-handoff.md) |
| 2 | [`../README.md`](../README.md) |
| 3 | [`../docs/vision.md`](../docs/vision.md) |
| 4 | [`../design/configuration-journey.md`](../design/configuration-journey.md) |
| 5 | [`phase-1-scaffold.md`](phase-1-scaffold.md) |

---

## `docs/` — technical product spec

| File | Contents |
|------|----------|
| [README.md](../docs/README.md) | Docs index |
| [vision.md](../docs/vision.md) | Goals, personas, phases |
| [architecture.md](../docs/architecture.md) | Components, Docker deployment |
| [data-model.md](../docs/data-model.md) | Entities, RuntimeConfig, jobs |
| [compound-knowledge.md](../docs/compound-knowledge.md) | Additive datasets, agent union RAG |
| [chat-and-rag.md](../docs/chat-and-rag.md) | Prompt assembly, streaming, multi-dataset |
| [ingestion-parse-assistant.md](../docs/ingestion-parse-assistant.md) | Extract, LLM suggest, URL fetch |
| [inference-runtime.md](../docs/inference-runtime.md) | Embedded llm + chroma in compose |
| [dev-environments.md](../docs/dev-environments.md) | **Docker on WSL2** (locked) |
| [docker-wsl-setup.md](../docs/docker-wsl-setup.md) | Windows GPU + WSL prerequisites |
| [training-and-fine-tune.md](../docs/training-and-fine-tune.md) | RAG vs LoRA; train profile |
| [tech-stack.md](../docs/tech-stack.md) | Vue, Fastify, compose, defaults |
| [security.md](../docs/security.md) | SSRF, uploads, isolation |
| [glossary.md](../docs/glossary.md) | Terms |
| [roadmap.md](../docs/roadmap.md) | Phase 0→4 summary |
| [testing-and-eval.md](../docs/testing-and-eval.md) | Future eval hooks |

---

## `design/` — UX & API shapes

| File | Contents |
|------|----------|
| [README.md](../design/README.md) | Design index |
| [configuration-journey.md](../design/configuration-journey.md) | **Acquire → Ingest → Train** steps |
| [ingestion-wizard.md](../design/ingestion-wizard.md) | Pillar 2 UI detail |
| [onboarding-first-run.md](../design/onboarding-first-run.md) | First-run wizard |
| [training-pillar-ui.md](../design/training-pillar-ui.md) | Pillar 3 UI stub |
| [screens-and-routes.md](../design/screens-and-routes.md) | Vue Router table |
| [chat-ui.md](../design/chat-ui.md) | Chat layout, sources |
| [runtime-settings.md](../design/runtime-settings.md) | Docker/LLM status UI |
| [docker-stack.md](../design/docker-stack.md) | Compose services |
| [api-contracts.md](../design/api-contracts.md) | REST/SSE stub |

---

## `plans/` — execution

| File | Contents |
|------|----------|
| [README.md](README.md) | Plans index |
| [cursor-session-handoff.md](cursor-session-handoff.md) | **Agent bootstrap** |
| [documentation-map.md](documentation-map.md) | This file |
| [mvp-backlog.md](mvp-backlog.md) | Epics A–G |
| [phase-0-design.md](phase-0-design.md) | Design phase (complete) |
| [phase-1-scaffold.md](phase-1-scaffold.md) | **Next work** |
| [open-decisions.md](open-decisions.md) | Defaults for Phase 1 |

---

## `runtime/` — operations scaffold

| Path | Contents |
|------|----------|
| [README.md](../runtime/README.md) | Runtime assets |
| [compose/compose.yml](../runtime/compose/compose.yml) | Stub stack |
| [compose/.env.example](../runtime/compose/.env.example) | Env template |
| [compose/README.md](../runtime/compose/README.md) | How to run chroma today |

---

## Agent & editor entrypoints

| File | Role |
|------|------|
| [AGENTS.md](../AGENTS.md) | Agent rules |
| [CLAUDE.md](../CLAUDE.md) | Long-form agent bootstrap |
| [.cursorrules](../.cursorrules) | Cursor contract |
| [.cursor/rules/big-brain-product.mdc](../.cursor/rules/big-brain-product.mdc) | Always-on rule |

---

## Not written yet (Phase 1+)

- `apps/api/`, `apps/web/` source
- `packages/shared` Zod schemas
- OpenAPI YAML
- `runtime/training/` Docker image
- Root `package.json`

---

## Sibling reference (optional paths)

If parent `LLM_Workspace` is on disk:

- `llm-playground/spikes/rag-lora-expert-track/` — RAG prompt, Chroma patterns (LM Studio was spike-only)
- `the-lab/` — production patterns when promoting modules