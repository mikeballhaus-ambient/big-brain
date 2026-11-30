# Product roadmap

**Active work:** Acquire polish and MCP hardening ([`../plans/mcp-implementation.md`](../plans/mcp-implementation.md)).

**MVP shipped:** chat, RAG, Agent, Personality, Acquire source kinds (file, URL, API, feed, git, SQLite).

| Doc | Role |
|-----|------|
| [`../plans/mvp-backlog.md`](../plans/mvp-backlog.md) | H0–H2 backlog |
| [`../plans/acquire-sources-roadmap.md`](../plans/acquire-sources-roadmap.md) | Spec |
| [`../design/acquire-sources.md`](../design/acquire-sources.md) | Types + API |

## Shipped (Acquire)

- **Files:** `.txt`, `.md`, `.pdf`, `.doc`, `.docx` (UI tab: **Files**)
- URL (HTML snapshot), **RSS/Atom feed** snapshot, **GitHub repo** archive snapshot, SQLite per-table extract, **REST API** JSON snapshot (v1)
- Ingest wizard, RAG, runtime orchestration

## H2 — REST API snapshot (v1 shipped)

- `kind: api` — GET JSON, SSRF-safe fetch, optional request `headers[]`
- Normalized text artifact → ingest
- Mock: `npm run fixtures:api` → `http://127.0.0.1:9081/v1/crops`

## H4 — RSS / Atom feed (v1 shipped)

- `kind: feed` — on-demand snapshot; optional headers; `maxEntries`
- Mock: `npm run fixtures:feed` → `http://127.0.0.1:9082/ag-updates.rss.xml`

## H5 — GitHub repo (v1 shipped)

- `kind: git` — archive fetch from `github.com` / `codeload.github.com` only; optional headers for private repos
- `npm run test:git-snapshot`

## H6 — MCP tools

| Item | Status |
|------|--------|
| **M1 — Configure & probe** | Shipped — **Configure → Tools & MCP** (`/settings/mcp`); stdio CRUD + Test (`list_tools`) |
| **M2 — Chat tool loop** | Shipped — enabled stdio servers join chat; SSE tool events + collapsible UI |
| **M3 — Per-chat toggles** | Shipped — **Tools for this chat** + IndexedDB per tab |
| **M4 — HTTP MCP + polish** | Shipped — HTTP transport, import JSON, agent default MCP ids |

Implementation: [`../plans/mcp-implementation.md`](../plans/mcp-implementation.md)

## Shipped — split inference (`llm-chat` + `llm-embed`)

- Compose services **`llm-chat`** (8081) and **`llm-embed`** (8082); API `LLM_URL` vs `EMBED_URL`
- Design: [`../design/embed-runtime.md`](../design/embed-runtime.md)

## Later

- Runtime UI start/stop for `llm-embed`; optional CPU-only embed profile
- API secrets store, POST methods, richer pagination
- URL Readability, shallow site crawl (add checkbox to crawl for current URL acquisition), PDF OCR
- Multi-user auth

## Removed from scope

**SQLite join inference** — not planned; SQLite stays upload → list tables → build ingest text only.