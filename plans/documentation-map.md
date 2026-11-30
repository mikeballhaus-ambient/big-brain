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
| [inference-runtime.md](../docs/inference-runtime.md) | Embedded llm-chat + llm-embed + chroma |
| [../design/embed-runtime.md](../design/embed-runtime.md) | llm-embed service, EMBED_URL, re-ingest |
| [gpu-model-tiers.md](../docs/gpu-model-tiers.md) | Chat variants (light/balanced/quality), VRAM tiers |
| [model-stack.md](../docs/model-stack.md) | Locked chat + embed choices (bigger-brain focus) |
| [devcontainer.md](../docs/devcontainer.md) | **Dev Containers required** (Reopen in Container) |
| [dev-environments.md](../docs/dev-environments.md) | Dev loop + Compose on WSL2 |
| [docker-wsl-setup.md](../docs/docker-wsl-setup.md) | Windows GPU + WSL prerequisites |
| [training-and-fine-tune.md](../docs/training-and-fine-tune.md) | RAG vs LoRA; train profile |
| [tech-stack.md](../docs/tech-stack.md) | Vue, Fastify, compose, defaults |
| [security.md](../docs/security.md) | SSRF, uploads, isolation |
| [glossary.md](../docs/glossary.md) | Terms |
| [roadmap.md](../docs/roadmap.md) | **Active roadmap** — PDF (H1), REST API (H2); SQLite joins parked |
| [acquire-sources.md](../design/acquire-sources.md) | Source kinds design stub |
| [testing-and-eval.md](../docs/testing-and-eval.md) | SSRF smoke + RAG golden eval |
| [../design/mcp-servers.md](../design/mcp-servers.md) | **Next feature:** user MCP config + chat tool loop |
| [mcp-implementation.md](mcp-implementation.md) | MCP phases M1–M4 |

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
| [api-contracts.md](../design/api-contracts.md) | REST/SSE/WS stub |
| [runtime-orchestration.md](../design/runtime-orchestration.md) | UI ops supervisor, WebSocket catalog |

---

## `plans/` — execution

| File | Contents |
|------|----------|
| [README.md](README.md) | Plans index |
| [cursor-session-handoff.md](cursor-session-handoff.md) | **Agent bootstrap** |
| [verification-runbook.md](verification-runbook.md) | Manual MVP verification checklist |
| [../fixtures/knowledge/README.md](../fixtures/knowledge/README.md) | Mock datasets for acquire/ingest/RAG QA |
| [documentation-map.md](documentation-map.md) | This file |
| [mvp-backlog.md](mvp-backlog.md) | **Acquire backlog (H0–H2)** |
| [acquire-sources-roadmap.md](acquire-sources-roadmap.md) | Acquire connectors spec |
| [phase-0-design.md](phase-0-design.md) | Design phase (complete, archive) |
| [phase-1-scaffold.md](phase-1-scaffold.md) | Scaffold milestone (complete, archive) |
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