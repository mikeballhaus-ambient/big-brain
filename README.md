# Big Brain

Chat with your agent and grow its knowledge through **Acquire → Ingest → optional Train** (RAG-first, user-approved ingest).

**Internal product framing:** Big Brain is the **first app built on [ECAN](design/ecan/whitepaper.md)** — a proving ground for the framework whitepaper and for **documented inference efficiency** (see [`design/ecan/`](design/ecan/README.md)).

## Quick start (dev container)

1. Open this repo in Cursor → **Dev Containers: Reopen in Container**
2. See [`docs/devcontainer.md`](docs/devcontainer.md) and [`docs/docker-wsl-setup.md`](docs/docker-wsl-setup.md)
3. `cp runtime/compose/.env.example runtime/compose/.env` (first time)
4. `npm run dev` → UI at **http://localhost:5174** (Vite → API `:4101`)

Prod-like smoke: `npm run docker:up` → **http://localhost:4100**

## Verification checklist (manual)

| Step | Command / UI |
|------|----------------|
| Health | `curl -s http://localhost:5174/api/v1/health` |
| Runtime | Settings → **Runtime** → **Verify manifest**; Start/Stop LLM |
| Grow | `/grow` → Acquire (file/URL) → Ingest (suggest → preview → approve) |
| Attach | Ingest auto-attaches, or **Agent** / dataset detail |
| RAG chat | `/chat` → ask about ingested content → **Sources** panel |
| Jobs | Dataset detail → **Ingest jobs** (retry on failure) |
| Mock knowledge | [`fixtures/knowledge/`](fixtures/knowledge/README.md) — `npm run fixtures:http` + `npm run seed:fixtures` |
| SSRF tests | `npm run test:ssrf` |
| RAG eval | `npm run eval:rag` (after attach + ingest) |
| ECAN reference | [`docs/ecan-replication.md`](docs/ecan-replication.md) — `npm run eval:ecan`, `eval:ncp` |

### Data & volumes

| Path / volume | Purpose |
|---------------|---------|
| `data/db/` | SQLite (datasets, sources, jobs) |
| `data/blobs/` | Extract artifacts |
| `data/companion.json` | One-time seed for SQLite `companion_profile` (agent prompt, datasets, MCP defaults) |
| Docker `bb-hf-cache` | HF weights for vLLM (not bind-mount under `/workspaces/…` in dev) |
| Docker `bb-chroma` | Vectors |

Re-ingest sources if vectors were created before the embed fallback (old rows may lack queryable embeddings).

### Train (optional)

Grow → **Train** — export chat JSONL, `compose.train.yml` stub, docs in [`docs/training-and-fine-tune.md`](docs/training-and-fine-tune.md).

## Repository layout

| Path | Purpose |
|------|---------|
| [`docs/`](docs/README.md) | Product & technical spec |
| [`design/`](design/README.md) | UX, routes, API contracts |
| [`plans/`](plans/README.md) | Session handoff, backlog, phases |
| [`apps/`](apps/README.md) | `web` (Vue/Vite), `api` (Fastify) |
| [`packages/shared/`](packages/README.md) | Zod schemas |
| [`runtime/`](runtime/README.md) | Docker Compose, vLLM `llm-chat` + `llm-embed`, manifests |

## Agents

New session: [`plans/cursor-session-handoff.md`](plans/cursor-session-handoff.md) → [`plans/documentation-map.md`](plans/documentation-map.md).

Rules: [`AGENTS.md`](AGENTS.md) · [`CLAUDE.md`](CLAUDE.md)