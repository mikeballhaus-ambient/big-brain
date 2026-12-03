# API contracts (stub)

> OpenAPI generation deferred to Phase 1 scaffold. Shapes align with [`../docs/data-model.md`](../docs/data-model.md).

Base URL: `/api/v1` (proxy from Vite in dev)

## Real-time (WebSocket)

| | |
|--|--|
| URL | `WS /api/v1/ws` |
| Purpose | Runtime load/unload, model download, ingest jobs, train profile — **not** chat tokens |
| Contract | [`runtime-orchestration.md`](runtime-orchestration.md) |

Long-running REST actions return **`202`** with `{ operationId }`; progress on WS until terminal event.

## Runtime (embedded)

| Method | Path | Body | Response |
|--------|------|------|----------|
| GET | `/runtime/status` | — | `{ api, chroma, llm, overall }` |
| GET | `/runtime/manifest` | — | `models.json` parsed |
| GET | `/runtime/manifest/verify` | — | Active models vs llm `/v1/models` |
| GET | `/runtime/config` | — | `RuntimeConfig` |
| GET | `/runtime/chat-variants` | — | `{ variants: ChatModelVariant[], activeId, defaultId }` from manifest |
| PATCH | `/runtime/config` | `RuntimeConfig` partial (`chatModelVariantId`, GPU layers, …) | `RuntimeConfig`; changing variant schedules `llm` restart |
| POST | `/runtime/restart` | — | `{ started: boolean }` |
| POST | `/runtime/llm/stop` | — | `202 { operationId }` → WS `runtime.llm.stopped` |
| POST | `/runtime/llm/start` | — | `202 { operationId }` → WS `runtime.llm.ready` |
| POST | `/runtime/llm/restart` | — | `202 { operationId }` → WS stop then start (personality / compose overlay) |
| POST | `/runtime/models/verify` | — | `202 { operationId }` → WS download progress |
| POST | `/train/jobs` | `{ exportId?, config? }` | `202 { operationId, jobId }` → WS `train.*` |
| GET | `/operations/:operationId` | — | Status snapshot (reconnect) |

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
| POST | `/datasets/:id/sources/file` | multipart `.txt` / `.md` / `.pdf` / `.doc` / `.docx` (binary types store raw + `extract.txt`) |
| POST | `/datasets/:id/sources/url` | `{ url }` |
| POST | `/datasets/:id/sources/feed/preview` | `FeedSourceRequest` — RSS/Atom sample |
| POST | `/datasets/:id/sources/feed` | `FeedSourceRequest` — fetch + `extract.txt` |
| POST | `/datasets/:id/sources/api/preview` | `ApiSourceRequest` — JSON snapshot sample |
| POST | `/datasets/:id/sources/api` | `ApiSourceRequest` — fetch + `extract.txt` |
| POST | `/datasets/:id/sources/git/preview` | `GitSourceRequest` — GitHub archive text sample |
| POST | `/datasets/:id/sources/git` | `GitSourceRequest` — fetch zip + `extract.txt` |
| POST | `/datasets/:id/sources/sqlite` | multipart `.sqlite` / `.db` — stores blob + schema snapshot; `extractStatus: pending` |
| POST | `/sources/:id/sqlite/list-tables` | Join prep: enable table selection (`sqlite_stage: extracted`) |
| POST | `/sources/:id/sqlite/build-ingest-text` | Dump selected tables → `extract.txt`; `extractStatus: ready` |
| GET | `/datasets/:id/sources` | |
| GET | `/sources/:sourceId` | |
| PATCH | `/sources/:sourceId` | `{ label }` — display name (e.g. distinguish duplicate filenames) |
| DELETE | `/sources/:sourceId` | Before ingest only (`409` if already ingested) |
| POST | `/sources/:sourceId/suggest` | Parse assist — `contentType`, `chunking`, `rationale` (model or heuristic) |
| POST | `/sources/:sourceId/preview` | Body `{ chunking? }` — first 10 chunks + total (no embed) |
| POST | `/sources/:sourceId/commit` | Body `{ chunking? }` — sync Chroma upsert + `ingest_jobs` |

## SQLite set (dataset)

| Method | Path | Notes |
|--------|------|-------|
| GET | `/datasets/:id/sqlite/set` | All `kind: sqlite` sources |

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
| GET | `/datasets/:id/jobs` | Recent ingest jobs (`state`, `errorMessage`, `statsChunks`) |
| GET | `/jobs/:jobId` | Single ingest job |

## Capabilities

| GET | `/capabilities` | `{ personality: { available: boolean } }` — GPU probe for Personality nav |

## Voices (personality adapters)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/voices` | List + active voice |
| POST | `/voices` | Create `{ name }` |
| PATCH | `/voices/:id` | `{ name?, description? }` |
| POST | `/voices/:id/improve-description` | LLM refines voice description |
| POST | `/voices/:id/generate-dataset` | LLM writes training JSONL to exports |
| POST | `/voices/:id/examples` | Legacy: save chat JSONL for this voice |
| POST | `/voices/:id/prepare` | Bundle training examples |
| POST | `/voices/:id/train` | GPU train adapter |
| POST | `/voices/:id/install` | Merge for runtime |
| POST | `/voices/:id/activate` | Set active voice (prompt from `description`; no train required) |
| POST | `/voices/:id/use` | Activate + enable adapter/merged weights when `ready` |
| POST | `/voices/use-default` | Activate seeded **Standard** voice (plain default personality); companion base stays global |
| DELETE | `/voices/:id` | Remove voice + on-disk artifacts |

## Training (companion voice)

| Method | Path | Notes |
|--------|------|-------|
| GET | `/training/status` | JSONL counts, adapter/merged flags, next steps |
| PATCH | `/training/voice-config` | `{ mode?: off \| merged \| adapter }` |
| POST | `/training/save-chat-examples` | `{ jsonl }` → `data/training/exports/` |
| POST | `/training/build-sft` | Prepare merged example bundle (server) |
| POST | `/training/run` | GPU train job (Docker on host) |
| POST | `/training/merge` | Install trained voice for runtime |
| POST | `/training/sync-companion-prompt` | Applies `COMPANION_GLOBAL_BASE_PROMPT` to agent base instructions |

## MCP servers

| Method | Path | Notes |
|--------|------|-------|
| GET | `/mcp/servers` | List `McpServerConfig` + last probe status |
| POST | `/mcp/servers` | Create (stdio or http) |
| POST | `/mcp/servers/import` | Body `{ json }` — Cursor `mcpServers` map → create rows (SSRF on URLs) |
| POST | `/mcp/servers/ensure-defaults` | Idempotent — add missing recommended presets; `{ added: string[] }` |
| PATCH | `/mcp/servers/:id` | Update; `enabled` toggle |
| DELETE | `/mcp/servers/:id` | Remove config |
| POST | `/mcp/servers/:id/test` | Connect, `list_tools`, disconnect — no chat |

Design: [`mcp-servers.md`](mcp-servers.md)

## Chat

| Method | Path | Notes |
|--------|------|-------|
| POST | `/chat` | Non-streaming (debug) |
| POST | `/chat/stream` | Body: `{ messages, useRag?, datasetIds?, mcpServerIds?, useTools? }` — SSE: `rag_hits`, `token`, `tool_call_*`, `done`, `error`. Pre-stream failure (no SSE): JSON `{ error, errorClass: assurance_blocked \| supervisor_hold \| operational_error, riskCode? }` with HTTP 400 or 423. |
| GET | `/companion` | Singleton profile + `datasetIds` |
| GET | `/companion/summary` | Profile + attached dataset names, chunk counts, `totalChunks` |
| PATCH | `/companion` | `name`, `systemPrompt` (base only—no personality block), `ragTopK`, `temperature`, `defaultMcpServerIds`, `addDatasetIds`, `removeDatasetIds` |
| GET | `/sessions` | |
| GET | `/sessions/:id/messages` | |
| POST | `/sessions` | `{ agentProfileId }` |
| GET | `/sessions/:id/todos` | Per-tab todo list (companion; ECAN-off OK) |
| PATCH | `/sessions/:id/todos` | Add/update todos (`OwmTodoMutate`) |
| POST | `/sessions/delegations` | Request child tab delegation |
| GET | `/sessions/delegations` | List by `parentSessionId` or `childSessionId` |
| PATCH | `/sessions/delegations/:id` | Bind child session id |
| POST | `/sessions/delegations/:id/complete` | Child result → parent |
| GET | `/sessions/delegations/policy` | Effective sub-agent policy (gate config) |

## SSE event shapes (sketch)

```ts
type ChatStreamEvent =
  | { type: "token"; delta: string }
  | { type: "rag_hits"; hits: RagHit[] }
  | { type: "tool_call_start"; toolCallId: string; toolName: string; ... }
  | { type: "tool_call_done"; toolCallId: string; toolName: string; ok: boolean; ... }
  | { type: "tool_error"; message: string; ... }
  | { type: "done"; messageId: string; assistantMessage: ChatMessage; toolActivity?: ... }
  | { type: "error"; message: string };
```

Full Zod union: `packages/shared/src/schemas.ts` (`ChatStreamEventSchema`).

## Errors

- JSON `{ error: string, code?: string }`
- HTTP 400 validation, 502 provider failure, 403 SSRF blocked