# Documentation map

**Purpose:** Full index for humans and agents. **v1 product + ECAN reference** — December 2026.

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
| [roadmap.md](../docs/roadmap.md) | Shipped v1 + **Later** backlog |
| [acquire-sources.md](../design/acquire-sources.md) | Source kinds design stub |
| [testing-and-eval.md](../docs/testing-and-eval.md) | SSRF smoke + RAG golden eval |
| [local-ecan-testing.md](../docs/local-ecan-testing.md) | ECAN lab UI, env, rogue/NCP local batteries |
| [manual-walkthrough-scenarios.md](../docs/manual-walkthrough-scenarios.md) | Manual Chat walkthroughs — todos, delegation, RAG, ECAN |
| [ecan-lab.md](../design/ecan-lab.md) | ECAN lab navigation, merge rules, Chat bench arms |
| [ecan-offloaded-cognition-ux.md](../design/ecan-offloaded-cognition-ux.md) | Per-turn offload trace: OWM, todos, neural-memory MCP |
| [ecan-p3-neural-memory.md](ecan-p3-neural-memory.md) | **Plan:** P3 todos, ledger, neural-memory MCP, Turn trace |
| [ecan-competence-catalog-v2.md](ecan-competence-catalog-v2.md) | **Plan:** Signed program templates + dataset competences (catalog v2) |
| [ecan-p4-delegation.md](ecan-p4-delegation.md) | **Plan:** Delegation MCP, UI sub-tabs, single-LLM queue, P4 child manifests |
| [../design/ecan-delegation-mcp.md](../design/ecan-delegation-mcp.md) | Controlled delegation (program templates vs child manifest) |
| [../design/session-todos.md](../design/session-todos.md) | Session todos — companion feature, ECAN audits when on |
| [../design/session-delegation.md](../design/session-delegation.md) | Session delegation — companion + ECAN bolt-on |
| [../design/ecan-bolt-on.md](../design/ecan-bolt-on.md) | ECAN assurance over existing companion APIs |
| [../design/sub-agent-policy.md](../design/sub-agent-policy.md) | Engineer sub-agent / delegation gate controls |
| [../design/ecan-savings-ui.md](../design/ecan-savings-ui.md) | Per-tab/turn savings + audit risk indicators (paired) |
| [../design/chat-assurance-vs-errors.md](../design/chat-assurance-vs-errors.md) | Assurance-blocked vs operational error display taxonomy |
| [../design/ecan/colleague-review.md](../design/ecan/colleague-review.md) | **ECAN** colleague feedback packet |
| [../design/ecan/README.md](../design/ecan/README.md) | **ECAN** doc index (`design/ecan/`) |
| [../design/ecan/ecan-framework-specification-v1.0.pdf](../design/ecan/ecan-framework-specification-v1.0.pdf) | **ECAN Framework Specification v1.0** |
| [../design/ecan/ecan-framework-specification-v1.1.md](../design/ecan/ecan-framework-specification-v1.1.md) | ECAN framework specification v1.1 (canonical) |
| [../design/ecan/LICENSE.md](../design/ecan/LICENSE.md) | ECAN whitepaper license (CC BY 4.0) |
| [../design/ecan/executive-summary.md](../design/ecan/executive-summary.md) | ECAN executive summary |
| [../design/ecan/owm-storage-options.md](../design/ecan/owm-storage-options.md) | OWM storage catalog |
| [../design/ecan/energy-quantification.md](../design/ecan/energy-quantification.md) | ECAN energy / NCP-E quantification |
| [../design/mcp-servers.md](../design/mcp-servers.md) | User MCP config + chat tool loop |
| [../design/mcp-tool-arg-policy.md](../design/mcp-tool-arg-policy.md) | P4 MCP tool argument policy (paths, URLs, SQL tables) |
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
| [mvp-backlog.md](mvp-backlog.md) | Acquire/MCP backlog history (H0–H6 **done**) |
| [v2-roadmap.md](v2-roadmap.md) | **v2.0 program** — A/B/C planning stubs |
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

## Implemented in repo (Phase 1)

- `apps/api`, `apps/web`, `packages/shared`, root `package.json`, `runtime/compose`, `runtime/training/`
- Sibling ECAN repo + packaging: [`ecan-package-segregation.md`](ecan-package-segregation.md) (`../ecan`)
- OpenAPI: shapes in `design/api-contracts.md` (no standalone YAML yet)

---

## Sibling reference (optional paths)

If parent `LLM_Workspace` is on disk:

- `llm-playground/spikes/rag-lora-expert-track/` — RAG prompt, Chroma patterns (LM Studio was spike-only)
- `the-lab/` — production patterns when promoting modules