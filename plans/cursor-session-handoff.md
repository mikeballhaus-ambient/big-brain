# Cursor session handoff — Big Brain

**Purpose:** Bootstrap a **new chat** when Cursor workspace root is **`big-brain/`**.

**Last updated:** November 2026 · **Phase 0 design complete** → next: **Phase 1 scaffold**

**Full doc index:** [`documentation-map.md`](documentation-map.md)

---

## One-line pitch

**Big Brain** — companion chat app whose knowledge **grows additively** via stepped config: **Acquire → Ingest (RAG) → optional Train**, running as **Docker Compose on WSL2** with embedded **Chroma + llama-server**.

---

## New agent: read in order

1. This file (locked decisions + what is **not** built)
2. [`../docs/vision.md`](../docs/vision.md)
3. [`../design/configuration-journey.md`](../design/configuration-journey.md)
4. [`../docs/compound-knowledge.md`](../docs/compound-knowledge.md)
5. [`phase-1-scaffold.md`](phase-1-scaffold.md) — **start implementation here**
6. [`mvp-backlog.md`](mvp-backlog.md)

Deep dives when touching an area: [`documentation-map.md`](documentation-map.md).

---

## Locked decisions (do not relitigate without user)

| Area | Decision |
|------|----------|
| **Deployment** | Entire stack in **Docker Compose on WSL2**; browser `localhost:4100` |
| **LLM** | **`llm` service** — llama.cpp server, GGUF in `data/models/`; **no LM Studio** in product path |
| **Vectors** | **Chroma** container + volume |
| **Knowledge** | **RAG only** for facts; datasets compound on agent |
| **Config UX** | Stepped **Grow brain** — Acquire → Ingest → optional Train |
| **Additive rule** | New data **appends**; use `addDatasetIds`; no silent replace |
| **Ingest** | Model may **suggest** parse profile; user **must approve** before embed |
| **URL v1** | Single URL + [`../docs/security.md`](../docs/security.md) SSRF |
| **Training** | Pillar 3 only; **`compose --profile train`** — not native Windows TRL in API |
| **UI** | Vue 3 + PrimeVue + Tailwind; **not** Gradio for product |
| **API** | Node **Fastify** + Zod |
| **Git** | Own repo; parent `LLM_Workspace` gitignores `big-brain/` |
| **Repo path** | Prefer `~/projects/big-brain` in WSL (not `/mnt/c` for models) |

Defaults table: [`open-decisions.md`](open-decisions.md) (all rows have defaults for Phase 1).

---

## Product flow (configuration)

```text
Grow brain (/grow)
  1. Acquire     — dataset pick/create, file|URL, extract
  2. Ingest      — parse assist, preview, approve → Chroma
  2.4 Attach     — additive link to agent(s)
  3. Train       — optional; GGUF import; RAG unchanged
Chat (/chat)     — RAG over all agent.datasetIds
```

---

## Architecture snapshot

- **Browser** → `web` / `api` (port 4100)
- **api** → `http://chroma:8000`, `http://llm:8081/v1` (Docker DNS)
- **Persistence:** SQLite + blobs + Chroma volume + GGUF bind-mount

Diagrams: [`../docs/architecture.md`](../docs/architecture.md), [`../design/docker-stack.md`](../design/docker-stack.md)

---

## Repository state (Phase 0)

| Exists | Missing (Phase 1) |
|--------|-------------------|
| `docs/`, `design/`, `plans/` | `package.json`, `apps/*` source |
| `runtime/compose/compose.yml` stub | Dockerfiles, real `llm` image |
| `AGENTS.md`, `.cursorrules`, handoff | OpenAPI, CI |

**Do not** implement features ahead of docs without updating `docs/` or `design/`.

---

## Phase 1 entry (user trigger)

User says **“scaffold phase 1”** → follow [`phase-1-scaffold.md`](phase-1-scaffold.md):

- npm workspaces under `big-brain/`
- `apps/api/Dockerfile`, `apps/web/Dockerfile`
- Compose `--profile app up --build`
- `GET /api/v1/runtime/status`

**Do not** run npm from `LLM_Workspace/` parent root.

---

## Reference code (sibling repos, optional)

If `LLM_Workspace` parent exists on disk:

| Path | Use |
|------|-----|
| `llm-playground/spikes/rag-lora-expert-track/` | RAG prompt shape, chunk metadata, Chroma HTTP |
| `the-lab/` | Provider patterns when promoting later |

Spike used **LM Studio**; Big Brain uses **embedded llm container** instead.

---

## Open items (minor, not blocking Phase 1)

| Item | Default |
|------|---------|
| Product display name | “Big Brain”; default agent **Companion** |
| Git remote | User adds when ready |
| PDF in first file ingest | MD/TXT first; PDF in Epic D |

---

## Suggested first message in new chat

> Read `plans/cursor-session-handoff.md` and `plans/phase-1-scaffold.md`, then scaffold Phase 1 Docker + Vue + Fastify per docs.

---

## Maintainer

Michael Ballhaus — companion / portfolio product (independent of THE-LAB repo).