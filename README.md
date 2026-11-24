# Big Brain

**Status:** Phase 0 **design complete** — ready for **Phase 1 scaffold** (no application code yet).

Personal **domain companion**: chat with an agent whose knowledge **grows additively** via stepped configuration (**Acquire → Ingest → optional Train**). Stack runs **entirely in Docker on WSL2** (embedded Chroma + llama-server).

---

## New Cursor session (agents)

**Start here:** [`plans/cursor-session-handoff.md`](plans/cursor-session-handoff.md)

Full index: [`plans/documentation-map.md`](plans/documentation-map.md)

**Suggested user prompt for Phase 1:**

> Read `plans/cursor-session-handoff.md` and scaffold Phase 1 per `plans/phase-1-scaffold.md`.

---

## Open in Cursor (humans)

1. Clone under **WSL2** (`~/projects/big-brain`) — [`docs/docker-wsl-setup.md`](docs/docker-wsl-setup.md)
2. **Remote - WSL** — workspace root = this folder
3. Stack (when built): `docker compose -f runtime/compose/compose.yml up`
4. Browser: `http://localhost:4100`
5. **Git:** own repo; parent `LLM_Workspace` gitignores this tree

**Agent rules:** [`AGENTS.md`](AGENTS.md) · [`CLAUDE.md`](CLAUDE.md) · [`.cursorrules`](.cursorrules)

---

## Repo layout

| Path | Purpose |
|------|---------|
| [`docs/`](docs/README.md) | Product & technical spec |
| [`design/`](design/README.md) | UX, routes, API shapes |
| [`plans/`](plans/README.md) | Phases, backlog, **handoff** |
| [`runtime/`](runtime/README.md) | Compose, manifests (stub) |
| `apps/` | *(Phase 1)* Vue + API |
| `packages/` | *(Phase 1)* shared Zod types |

---

## North star

- **Chat** with RAG over **all datasets** attached to an agent (**big brain**).
- **Grow brain** wizard: get data → index → optionally tune behavior.
- **Compound rule:** new knowledge **adds**; previous datasets stay unless explicitly removed.
- **No LM Studio** — embedded **llm** service; training via optional **compose train profile**.

---

## Core docs (quick)

| Topic | File |
|-------|------|
| Stepped configuration | [`design/configuration-journey.md`](design/configuration-journey.md) |
| Additive knowledge | [`docs/compound-knowledge.md`](docs/compound-knowledge.md) |
| Docker / WSL | [`docs/dev-environments.md`](docs/dev-environments.md) |
| Architecture | [`docs/architecture.md`](docs/architecture.md) |
| Next build step | [`plans/phase-1-scaffold.md`](plans/phase-1-scaffold.md) |
| Backlog | [`plans/mvp-backlog.md`](plans/mvp-backlog.md) |

---

## Prior art (optional sibling paths)

| Track | Reuse |
|-------|--------|
| [`../llm-playground/spikes/rag-lora-expert-track/`](../llm-playground/spikes/rag-lora-expert-track/) | RAG prompts, chunking, Chroma |
| [`../the-lab/`](../the-lab/) | Production patterns when promoting |