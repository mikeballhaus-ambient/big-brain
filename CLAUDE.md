# CLAUDE.md — Big Brain

Guidance when the working directory is this repo root.

## What this is

A **companion application**: users **chat** with an agent and **configure** domain knowledge via datasets (files + URLs). An **ingestion copilot** helps choose parse/chunk settings before vectors are written.

Big Brain is also the **open reference app** for **[ECAN](design/ecan/ecan-framework-specification-v1.1.md)** (SPINE, OWM, CCP, NCP-E).

**Runtime:** Docker Compose (`api`, `web`, `chroma`, `llm-chat`, `llm-embed`); packaged UI at `localhost:4100`. **Development:** Dev Containers (Reopen in Container). See [`docs/devcontainer.md`](docs/devcontainer.md).

## Session bootstrap

1. [`plans/cursor-session-handoff.md`](plans/cursor-session-handoff.md)
2. [`plans/documentation-map.md`](plans/documentation-map.md)
3. [`docs/vision.md`](docs/vision.md)
4. [`design/configuration-journey.md`](design/configuration-journey.md)
5. [`docs/roadmap.md`](docs/roadmap.md) for shipped vs next

## Non-negotiable

- **`package.json` and npm** only at this repo root.
- **User-approved ingest** — [`design/ingestion-wizard.md`](design/ingestion-wizard.md).
- **SSRF** for URL fetch — [`docs/security.md`](docs/security.md).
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
| API contracts | `design/api-contracts.md` |
| ECAN framework | `design/ecan/ecan-framework-specification-v1.1.md` |
| ECAN in-app | `docs/ecan-mapping.md` |
