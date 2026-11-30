# Ingestion and parse assistant

## Principle

**Deterministic extract + chunk** is authoritative. The **model suggests** a `ParseProfile`; the **user approves**; the **worker** indexes.

## Pipeline stages

| Stage | Owner | Output |
|-------|-------|--------|
| Acquire | API | Raw bytes or HTML |
| Extract | Worker (deterministic) | Normalized text/markdown artifact |
| Suggest | API + LLM | Proposed `ParseProfile` patch (JSON) |
| Preview | Worker | First N chunks (no embed) |
| Commit | Worker | Full chunk + embed + vector upsert |

## File extractors

| MIME / ext | Library |
|------------|---------|
| `.txt`, `.md` | UTF-8 read |
| `.pdf` | pdf-parse |
| `.docx` | mammoth |
| `.doc` | word-extractor |
| `.html` | cheerio + readability |
| `.csv` | row iterator → table mode |

## Web fetch (v1)

- **Single URL** GET (redirect limit 5)
- HTML → **main content** (Readability + jsdom)
- Store: final URL, `fetchedAt`, optional raw HTML for re-parse
- **No** authenticated fetch in v1

## Web fetch (v2)

- Shallow same-site crawl (`maxDepth`, `maxPages`)
- `robots.txt` respect (default on)
- Sitemap discovery

## ParseProfile fields (summary)

See [`data-model.md`](data-model.md). Chunking methods:

| Method | Use case |
|--------|----------|
| `by_heading` | Docs with clear H1–H3 |
| `fixed_tokens` | Uniform size + overlap |
| `by_row` | CSV / logs |
| `parent_child` | Long pages: small child chunks, parent summary (later) |

## Model assist prompt (outline)

**Inputs (bounded):**

- Source kind, filename or URL
- Stats: char count, page count, heading list, table count
- Sample: first ~6–8k chars + one mid sample

**Outputs (JSON schema, validated by API):**

- `contentType`, `chunking`, optional `web.mainContentSelector`
- `warnings[]`, `rationale` (short, for UI)

**Constraints:**

- Temperature ≤ 0.3
- Reject invalid JSON; show raw failure in UI
- Never pass secrets or full huge files to the model

## Re-ingest

When user edits parse profile → new `version` → optional **Re-index all sources** job queue.

## UI entry points

- Dataset detail → **Add source** (file | URL)
- Source detail → **Suggest parse** → **Preview** → **Approve & ingest**

See [`../design/ingestion-wizard.md`](../design/ingestion-wizard.md).