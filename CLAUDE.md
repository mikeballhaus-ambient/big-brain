# CLAUDE.md — Big Brain

Guidance when the working directory is **`big-brain/`** (this repo root).

## What this is

A **companion application**: users **chat** with an agent and **configure** domain knowledge via datasets (files + URLs). An **ingestion copilot** helps choose parse/chunk settings before vectors are written.

**Not** the LLM_Workspace meta root. **Not** THE-LAB unless explicitly promoting modules.

**Embedded product:** **Docker Compose** (`api`, `web`, `chroma`, `llm-chat`, `llm-embed`); browser at `localhost:4100`. **Development:** **Dev Containers** (Reopen in Container) for Linux npm/tests. Not LM Studio. See [`docs/devcontainer.md`](docs/devcontainer.md).

## Session bootstrap

1. [`plans/cursor-session-handoff.md`](plans/cursor-session-handoff.md)
2. [`plans/documentation-map.md`](plans/documentation-map.md)
3. [`docs/vision.md`](docs/vision.md)
4. [`design/configuration-journey.md`](design/configuration-journey.md)
5. [`plans/phase-1-scaffold.md`](plans/phase-1-scaffold.md) when implementing

## Non-negotiable

- **`package.json` and npm** only under `big-brain/` (when scaffold exists).
- **User-approved ingest** — see [`design/ingestion-wizard.md`](design/ingestion-wizard.md).
- **SSRF** before URL fetch ships — [`docs/security.md`](docs/security.md).
- **Commits** only when the user asks.

## Agent rules

Full rules: [`AGENTS.md`](AGENTS.md). Cursor contract: [`.cursorrules`](.cursorrules).

## Docs map

| Area | Path |
|------|------|
| Architecture | `docs/architecture.md` |
| Data model | `docs/data-model.md` |
| Chat + RAG | `docs/chat-and-rag.md` |
| Parse + URL | `docs/ingestion-parse-assistant.md` |
| API stub | `design/api-contracts.md` |

## Parent workspace (optional)

Lives alongside `LLM_Workspace` on disk. Career/training docs remain in parent `plans/` — not in this repo.