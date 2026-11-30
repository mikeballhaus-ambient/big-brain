# Implementation backlog — Acquire sources

**Roadmap:** [`../docs/roadmap.md`](../docs/roadmap.md) · **Spec:** [`acquire-sources-roadmap.md`](acquire-sources-roadmap.md)

| ID | Story | Acceptance |
|----|-------|------------|
| **H0** | Design: types, API contracts, SQLite upload | **Done** |
| **H1** | **PDF file extraction** | **Done** (v1) |
| **H2** | **REST API snapshot** | **Done (v1):** `kind: api`; preview + add; JSON→text; SSRF; `fixtures:api`; ingest path |

**Shipped:** file, URL, PDF, Word, SQLite table dumps, API snapshot, RSS/Atom feed, GitHub repo snapshot, ingest, RAG.

| **H4** | **RSS / Atom feed** | **Done (v1):** `kind: feed`; RAG verified in manual QA |

| **H5** | **GitHub repo** | **Done (v1):** `kind: git`; archive zip + text paths; `test:git-snapshot` |

| **H3** | **Word file extract** | **Done:** `.doc` / `.docx`; RAG verified in manual QA |

**Next (major):** **User-configured MCP servers** — [`../design/mcp-servers.md`](../design/mcp-servers.md), [`mcp-implementation.md`](mcp-implementation.md) (H6).

**Next (optional polish):** API secrets ref, multi-page defaults in UI, source citations for API/PDF pages in chat UI.