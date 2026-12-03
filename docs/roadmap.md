# Product roadmap

**v1 (shipped):** Embedded stack, companion **chat + RAG**, **Grow** (Acquire → Ingest → Train stub), **Agent** profile, **voices**, **Runtime** for `llm-chat`, split **`llm-embed`**, and **MCP** in chat. No backlog item is required for a usable local companion.

**Active work:** **v2.0 planning** — review stubs in [`../plans/v2-roadmap.md`](../plans/v2-roadmap.md). **Strategic frame:** Big Brain as **ECAN reference app** — implement and measure ECAN over time (see [`../design/ecan/README.md`](../design/ecan/README.md)).

**v1 maintenance:** choose items from **Later** below as needed.

| Doc | Role |
|-----|------|
| [`../plans/mvp-backlog.md`](../plans/mvp-backlog.md) | Acquire/MCP history (all v1 items **done**) |
| [`../plans/acquire-sources-roadmap.md`](../plans/acquire-sources-roadmap.md) | Acquire source specs (reference) |
| [`../design/acquire-sources.md`](../design/acquire-sources.md) | Types + API |
| [`../plans/mcp-implementation.md`](../plans/mcp-implementation.md) | MCP delivery checklist (**complete**) |
| [`../plans/v2-roadmap.md`](../plans/v2-roadmap.md) | **v2.0 program** (planning) |

## v2.0 (planning — not shipped)

| Track | Summary | Stub |
|-------|---------|------|
| **v2.0-A** | More example **domain knowledge** sample packs + seeding | [`../design/v2-sample-datasets.md`](../design/v2-sample-datasets.md) |
| **v2.0-B** | More example **personalities (voices)** + seed / UI | [`../design/v2-personality-presets.md`](../design/v2-personality-presets.md) |
| **v2.0-C** | **ECAN reference** — core stack shipped; **finish spec E2E (Phases A–E)** before publish; **last:** public repo + Zenodo URL | [`../plans/ecan-reference-implementation.md`](../plans/ecan-reference-implementation.md), [`../docs/ecan-mapping.md`](../docs/ecan-mapping.md), [`../design/ecan/ecan-framework-specification-v1.1.pdf`](../design/ecan/ecan-framework-specification-v1.1.pdf) |
| **ECAN packages** | Extract → publish → **separate ECAN source repo** (Big Brain consumes `@ecan-framework/*`) | [`../plans/ecan-package-segregation.md`](../plans/ecan-package-segregation.md) |

Finalize requirements in each stub, then replace this table with acceptance criteria and ship order.

## Shipped — companion & chat

- Streaming chat; **Knowledge** per tab; multi-dataset RAG; excerpt footer
- Agent: base instructions, attached datasets, focus datasets, temperature, default MCP ids
- **Personalities / voices** (Standard, Storyteller, custom descriptions; LoRA train path)
- Product how-to RAG (e.g. six-step PDF checklist) with numbered-list prompting

## Shipped — Grow & ingest

- **Acquire:** file (`.txt`, `.md`, `.pdf`, `.doc`, `.docx`), URL, REST **API** snapshot, **RSS/Atom** feed, **GitHub** archive, **SQLite** table extract
- **Ingest:** parse suggest, preview, per-source approve, ingest jobs, WebSocket progress
- **Bulk ingest** and **bulk re-ingest** (default chunking) on **Grow → Ingest**
- Chroma per dataset; re-ingest replaces vectors per `sourceId`; embed-dimension mismatch recovery

## Shipped — runtime & models

- Compose: **Chroma**, **`llm-chat`** (8081), **`llm-embed`** (8082, nomic, `trust-remote-code`)
- API `LLM_URL` / `EMBED_URL`; `RAG_EMBED_LOCAL` optional CPU MiniLM fallback
- Settings → **Runtime:** chat LLM start/stop/restart, manifest verify, embed health in status
- Design: [`../design/embed-runtime.md`](../design/embed-runtime.md), [`docker-stack.md`](../design/docker-stack.md)

## Shipped — MCP (H6)

| Milestone | Status |
|-----------|--------|
| M1 — Configure & probe | **Configure → Tools & MCP**; stdio CRUD + test |
| M2 — Chat tool loop | Tool calls in chat; SSE activity UI |
| M3 — Per-chat toggles | **Tools for this chat** + IndexedDB per tab |
| M4 — HTTP MCP + defaults | HTTP transport, JSON import, agent default MCP ids |
| M5 — Runtime pool | Warm pool; reconnect on config change |

Details: [`../plans/mcp-implementation.md`](../plans/mcp-implementation.md)

## Shipped — train (stub)

- Voice dataset copilot, export JSONL, `compose --profile train`, merge/import paths
- Not required for RAG; behavior SFT remains optional / out-of-band

## Later (unscheduled)

- **ECAN chat indicators** — **v1 + v1.1 shipped** (pre-turn 400 risk, delegation scope, NCP arm labels, savings fallback); optional NCP-E energy **tooltip** only — [`../design/ecan-savings-ui.md`](../design/ecan-savings-ui.md)
- Runtime UI start/stop for **`llm-embed`**; tighter CPU-only embed profile UX
- API secrets store (headers/auth for `kind: api`); POST methods; richer pagination
- URL Readability, shallow site crawl; **PDF OCR** for scanned documents
- Chat UI polish: API/PDF page citations, multi-page URL defaults
- MCP: OAuth broker, per-tool approval persistence
- Multi-user auth
- SQLite join inference (still **out of scope** — see below)

## Removed from scope

**SQLite join inference** — not planned. SQLite stays upload → list tables → build ingest text only.