# API contracts (stub)

> OpenAPI generation deferred to Phase 1 scaffold. Shapes align with [`../docs/data-model.md`](../docs/data-model.md).

Base URL: `/api/v1` (proxy from Vite in dev)

## Runtime (embedded)

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/runtime/status` | — | `{ api, chroma, llm, overall }` |
| GET | `/runtime/config` | — | `RuntimeConfig` |
| PATCH | `/runtime/config` | `RuntimeConfig` partial | `RuntimeConfig` |
| POST | `/runtime/restart` | — | `{ started: boolean }` |
| POST | `/runtime/models/verify` | — | Download/check GGUF manifest |

## Agents

| Method | Path | Notes |
|--------|------|-------|
| GET | `/agents` | List |
| POST | `/agents` | Create |
| GET | `/agents/:id` | |
| PATCH | `/agents/:id` | `addDatasetIds` / `removeDatasetIds` (additive; no silent replace) |
| DELETE | `/agents/:id` | |

## Datasets

| Method | Path | Notes |
|--------|------|-------|
| GET | `/datasets` | |
| POST | `/datasets` | `{ name, parseProfileId? }` |
| GET | `/datasets/:id` | Includes stats |
| PATCH | `/datasets/:id` | |
| DELETE | `/datasets/:id` | Drops vector collection |

## Sources

| Method | Path | Notes |
|--------|------|-------|
| POST | `/datasets/:id/sources` | multipart file **or** `{ url }` |
| GET | `/datasets/:id/sources` | |
| GET | `/sources/:sourceId` | |
| POST | `/sources/:sourceId/extract` | Trigger deterministic extract |
| POST | `/sources/:sourceId/suggest` | LLM parse profile suggestion |
| POST | `/sources/:sourceId/preview` | `{ parseProfile }` → chunks |
| POST | `/sources/:sourceId/commit` | Queue ingest job |

## Parse profiles

| Method | Path | Notes |
|--------|------|-------|
| GET | `/parse-profiles/:id` | |
| POST | `/parse-profiles` | Create version 1 |
| POST | `/parse-profiles/:id/versions` | New version |

## Jobs

| Method | Path | Notes |
|--------|------|-------|
| GET | `/jobs/:jobId` | Poll status |
| GET | `/datasets/:id/jobs` | Recent ingest jobs |

## Chat

| Method | Path | Notes |
|--------|------|-------|
| POST | `/chat` | Non-streaming (debug) |
| POST | `/chat/stream` | SSE: `token`, `rag_hits`, `done`, `error` |
| GET | `/sessions` | |
| GET | `/sessions/:id/messages` | |
| POST | `/sessions` | `{ agentProfileId }` |

## SSE event shapes (sketch)

```ts
type ChatStreamEvent =
  | { type: "token"; delta: string }
  | { type: "rag_hits"; hits: RagHit[] }
  | { type: "done"; messageId: string }
  | { type: "error"; message: string };
```

## Errors

- JSON `{ error: string, code?: string }`
- HTTP 400 validation, 502 provider failure, 403 SSRF blocked