# MVP backlog

Ordered for **single developer**, ~15 h/week. No dates — dependency order only.

## Epic A — Shell

| ID | Story | Acceptance |
|----|-------|------------|
| A1 | Monorepo scaffold (`apps/web`, `apps/api`, `packages/shared`) | `npm run dev` starts web + API |
| A2 | Runtime settings screen | Status for API/Chroma/LLM; model paths; restart |
| A3 | Chat UI shell (no RAG) | Stream via embedded llama-server |
| A0 | Docker compose | WSL `docker compose up` — chroma, llm, api, web |

## Epic B — Grow brain (stepped configuration)

| ID | Story | Acceptance |
|----|-------|------------|
| B0 | `/grow` wizard shell — 3 pillars | Steps UI; pillar progress |
| B1 | Pillar 1 Acquire — file + dataset pick/create | Source row; no vectors yet |
| B2 | Pillar 2 Ingest — suggest, preview, approve | Chroma upsert; job status |
| B3 | Pillar 2.4 — attach dataset to agent (**additive**) | Old `datasetIds` preserved |
| B4 | Brain summary on agent | Lists datasets + chunk counts |
| B5 | Pillar 3 Train — docs + export stub | Links to compose train profile |

See [`../design/configuration-journey.md`](../design/configuration-journey.md).

## Epic C — Agents & datasets (CRUD)

| ID | Story | Acceptance |
|----|-------|------------|
| C1 | Agent profile CRUD | Name, system prompt, dataset multi-select |
| C2 | Dataset CRUD | Name, status empty |
| C3 | SQLite persistence | Entities from `data-model.md` |

## Epic D — Ingest v1 (deterministic)

| ID | Story | Acceptance |
|----|-------|------------|
| C1 | File upload source | TXT/MD/PDF one format at a time OK |
| C2 | Fixed chunk profile | `fixed_tokens` + overlap |
| C3 | Embed + Chroma collection per dataset | `chunkCount` updated |
| C4 | RAG chat | Answers use attached datasets; sources panel |

## Epic E — URL fetch

| ID | Story | Acceptance |
|----|-------|------------|
| D1 | Safe fetch service | SSRF tests pass |
| D2 | Readability extract | Single URL → text artifact |
| D3 | URL source in wizard | Same ingest path as files |

## Epic F — Parse assistant

| ID | Story | Acceptance |
|----|-------|------------|
| E1 | Suggest endpoint + JSON schema | UI fills chunk form |
| E2 | Preview endpoint | 10 chunks without embed |
| E3 | Approve & ingest job | Async status on dataset detail |

## Epic G — Polish

| ID | Story | Acceptance |
|----|-------|------------|
| F1 | Ingest job errors visible | User can retry |
| F2 | README runbook | [`docker-wsl-setup.md`](../docs/docker-wsl-setup.md) + model volume |
| F3 | 5 golden Q&A eval script | Optional manual run |

## Explicitly later

- Shallow crawl, Playwright, LoRA/SFT UI
- Multi-user auth
- THE-LAB promotion PR