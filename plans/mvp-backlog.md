# Implementation backlog — Acquire & MCP

**Roadmap:** [`../docs/roadmap.md`](../docs/roadmap.md) · **Acquire spec:** [`acquire-sources-roadmap.md`](acquire-sources-roadmap.md) · **MCP:** [`mcp-implementation.md`](mcp-implementation.md)

**Status:** All v1 backlog rows below are **done**. No open H-track work remains.

| ID | Story | Status |
|----|-------|--------|
| **H0** | Design: types, API contracts, SQLite upload | **Done** |
| **H1** | PDF file extraction | **Done** |
| **H2** | REST API snapshot (`kind: api`) | **Done** |
| **H3** | Word extract (`.doc` / `.docx`) | **Done** |
| **H4** | RSS / Atom feed snapshot | **Done** |
| **H5** | GitHub repo archive snapshot | **Done** |
| **H6** | MCP servers in chat (M1–M5) | **Done** |

**Also shipped (not separate H rows):** URL acquire, full ingest wizard, RAG, Runtime orchestration, split `llm-chat` + `llm-embed`, bulk re-ingest, companion prompt/RAG how-to tuning.

## Optional polish (not scheduled)

Tracked under **Later** in [`../docs/roadmap.md`](../docs/roadmap.md): API secrets ref, richer API pagination, chat source citations for API/PDF pages, embed lifecycle in Runtime UI.