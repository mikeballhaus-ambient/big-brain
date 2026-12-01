# Cursor session handoff — Big Brain

**Purpose:** Bootstrap a **new chat** when Cursor workspace root is **`big-brain/`**.

**Last updated:** November 2026 · **MVP slice:** Grow (Acquire/Ingest/Train stub), RAG chat, Companion profile, ingest jobs · See [`verification-runbook.md`](verification-runbook.md)

**Full doc index:** [`documentation-map.md`](documentation-map.md)

---

## One-line pitch

**Big Brain** — companion chat app whose knowledge **grows additively** via stepped config: **Acquire → Ingest (RAG) → optional Train**. **First reference app for [ECAN](../design/ecan/whitepaper.md)** (proving ground for the framework + documented efficiency). **Tagline (internal):** *ECAN is the method; Big Brain is the proof.* **Dev Container** (required) + **Docker Compose** (**Chroma + `llm-chat` + `llm-embed`**).

---

## Developer workspace (verified)

| Item | Value |
|------|--------|
| **How to open** | WSL folder → **Dev Containers: Reopen in Container** — [`../docs/devcontainer.md`](../docs/devcontainer.md) |
| **Canonical clone** | `~/projects/big-brain` on Ubuntu WSL (`/home/mikeb/projects/big-brain`) |
| **Do not use for daily work** | Duplicate under `C:\Users\...\LLM_Workspace\big-brain` (stale risk) |
| **Stack up** | `npm run docker:up` inside dev container |
| **Smoke test** | `curl -s http://localhost:4100/api/v1/runtime/status` → `overall: "running"` |
| **UI (dev)** | `npm run dev` → http://localhost:5174 (Vite proxy → API :4101) |
| **Local data** | Repo root `data/` only (`DATA_DIR`); obsolete `apps/api/data/` auto-merged + removed on API start — [`../docs/dev-environments.md`](../docs/dev-environments.md) |
| **UI (compose)** | http://localhost:4100 from Windows; dark mode toggle in header |

**Dev container base image:** `mcr.microsoft.com/devcontainers/javascript-node:1-22-bookworm` (not `2-22-bookworm`).

---

## New agent: read in order

1. This file (locked decisions + what is **not** built)
2. [`../docs/vision.md`](../docs/vision.md)
3. [`../docs/devcontainer.md`](../docs/devcontainer.md) — assume user is **in** dev container
4. [`../design/configuration-journey.md`](../design/configuration-journey.md)
5. [`mvp-backlog.md`](mvp-backlog.md) — backlog history (H0–H6 done); summary [`../docs/roadmap.md`](../docs/roadmap.md)
6. [`phase-1-scaffold.md`](phase-1-scaffold.md) — what Phase 1 delivered (checklist done)

Deep dives: [`documentation-map.md`](documentation-map.md).

---

## Locked decisions (do not relitigate without user)

| Area | Decision |
|------|----------|
| **Development** | **Dev Containers** — **Reopen in Container**; Linux npm/tests; see `docs/devcontainer.md` |
| **Deployment** | Product stack in **Docker Compose** (`--profile app`); browser `localhost:4100` |
| **LLM** | **`llm-chat`** + **`llm-embed`** — vLLM OpenAI `/v1` on compose network; weights HF / LoRA under `data/` + `bb-hf-cache`; **no LM Studio** |
| **Vectors** | **Chroma** container + volume |
| **Knowledge** | **RAG only** for facts; datasets compound on **one Companion** (no persona picker in UI) |
| **Chat base model** | **Qwen3 Instruct**, 3 VRAM tiers; **text + RAG** focus — no vision/image gen v1 ([`docs/model-stack.md`](../docs/model-stack.md)) |
| **Operations** | **UI-only** load/unload/train/ingest; API + Docker; **WebSocket** live status ([`design/runtime-orchestration.md`](../design/runtime-orchestration.md)) |
| **Config UX** | Stepped **Grow brain** — Acquire → Ingest → optional Train |
| **Additive rule** | New data **appends**; use `addDatasetIds`; no silent replace |
| **Ingest** | Model may **suggest** parse profile; user **must approve** before embed |
| **URL v1** | Single URL + [`../docs/security.md`](../docs/security.md) SSRF |
| **Training** | Pillar 3 only; **`compose --profile train`** — not native Windows TRL in API |
| **UI** | Vue 3 + PrimeVue + Tailwind; **not** Gradio for product |
| **API** | Node **Fastify** + Zod |
| **Git** | Own repo; parent `LLM_Workspace` gitignores `big-brain/` |
| **Repo path** | **One** clone; WSL ext4 before Reopen in Container |

Defaults: [`open-decisions.md`](open-decisions.md).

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

- **Browser** → `web` → proxies `/api` → `api` (port 4100 on host)
- **api** → `http://chroma:8000`, `http://llm-chat:8081/v1`, `http://llm-embed:8082/v1` (Docker DNS)
- **Persistence:** `data/` bind-mount (SQLite, blobs, models) + `bb-chroma` volume

Diagrams: [`../docs/architecture.md`](../docs/architecture.md), [`../design/docker-stack.md`](../design/docker-stack.md)

---

## Repository state (November 2026)

### Built (Phase 1 initial)

| Area | Notes |
|------|--------|
| Monorepo | Root `package.json`, workspaces, `docker:up` / `down` / `logs` |
| `apps/api` | Fastify — runtime routes + `POST /api/v1/chat/stream` (SSE → **llm-chat** completions) |
| `apps/web` | Vue shell + **`/chat`** (`ChatView`) — Companion thread, streaming send; Runtime settings |
| `packages/shared` | Zod runtime types + `ChatStreamRequest` / events; `DEFAULT_COMPANION` system prompt |
| `runtime/compose` | chroma + **vLLM `llm-chat` + `llm-embed`** + api + web (`--profile app`) |
| `.devcontainer/` | Node 22 + docker-outside-of-docker |

### MVP shipped (verify with runbook)

| Area | Notes |
|------|--------|
| Grow B0–B5, B4 brain summary | `/grow`, Companion, parse assist |
| Datasets, sources, URL SSRF | SQLite + `npm run test:ssrf` |
| Ingest + jobs + WS `ingest.*` | Approve, dataset jobs, retry |
| RAG chat + sources panel | **`llm-embed`** (nomic); `RAG_EMBED_LOCAL=1` fallback |
| Runtime | Start/stop **llm-chat**, embed health in status, **Verify manifest** |
| Train stub | `compose.train.yml`, export JSONL |
| `npm run eval:rag` | Golden retrieval script |
| **ECAN reference (Phase 1)** | `BB_ECAN_REFERENCE=1` — P4 tool audit, OWM SQLite, plane manifest in chat — [`../docs/ecan-mapping.md`](../docs/ecan-mapping.md) |

### Next product work

**v1 backlog is complete.** Active product planning: **v2.0** tracks in [`v2-roadmap.md`](v2-roadmap.md). v1 **Later** items remain in [`../docs/roadmap.md`](../docs/roadmap.md).

Reopen a parked item only by explicit decision (update `docs/roadmap.md` first).

**Do not** implement behavior without updating `docs/` or `design/` when it changes product rules.

---

## Commands (dev container, repo root)

```bash
npm run dev                      # daily: chroma + llm-chat + llm-embed + Vite :5174 + API :4101 (HMR)
npm run docker:up                # prod-like smoke (stop dev first)
npm run docker:down
npm run docker:logs
npm run build
npm run test:ssrf
npm run eval:rag
curl -s http://localhost:5174/api/v1/runtime/status   # dev (Vite proxy)
curl -s http://localhost:4100/api/v1/runtime/status   # prod-like (nginx)
```

**Do not** run npm from `LLM_Workspace/` parent root.

---

## Reference code (sibling repos, optional)

If `LLM_Workspace` parent exists on disk:

| Path | Use |
|------|-----|
| `llm-playground/spikes/rag-lora-expert-track/` | RAG prompt shape, chunk metadata, Chroma HTTP |
| `the-lab/` | Provider patterns when promoting later |

Spike used **LM Studio**; Big Brain uses **embedded llm-chat + llm-embed** instead.

---

## Open items (minor)

| Item | Default |
|------|---------|
| Product display name | “Big Brain”; default agent **Companion** |
| Git remote | User adds when ready |
---

## Suggested first message in new chat

> Read `plans/cursor-session-handoff.md` and `docs/roadmap.md`. I'm in the dev container. v1 is shipped — use `npm run dev` unless I'm working on a **Later** item from the roadmap.

---

## Maintainer

Michael Ballhaus — companion / portfolio product (independent of THE-LAB repo).