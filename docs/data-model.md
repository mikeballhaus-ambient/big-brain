# Data model (logical)

> Types below are **design stubs** — not implemented. IDs are UUID strings unless noted.

## Entity diagram

```mermaid
erDiagram
  AgentProfile ||--o{ AgentDataset : attaches
  Dataset ||--o{ AgentDataset : ""
  Dataset ||--o{ Source : contains
  Dataset }o--|| ParseProfile : uses
  Source ||--o{ IngestJob : produces
  IngestJob }o--|| ParseProfile : applied_version
  RuntimeConfig ||--|| Workspace : one
```

## Workspace (v1: single default)

| Field | Notes |
|-------|-------|
| `id` | |
| `name` | e.g. "Local" |
| `runtimeConfigId` | Embedded LLM + Chroma paths/ports |

## RuntimeConfig

Persisted user tweaks; **defaults** come from `.env` + supervisor.

| Field | Notes |
|-------|-------|
| `chatGgufPath` | Under `data/models/` |
| `embedGgufPath` | Separate embed GGUF |
| `llmNGpuLayers` | CUDA offload |
| `chatMaxTokens` | |
| `embeddingMaxChars` | Safety cap per chunk |
| `enableThinking` | Default false |
| `expertLlmUrlOverride` | Optional debug only |

Internal (not user-edited in v1): `chromaUrl`, `llmUrl` → localhost ports from supervisor.

## AgentProfile

| Field | Notes |
|-------|-------|
| `id`, `name`, `description` | |
| `systemPrompt` | User-editable companion instructions |
| `datasetIds[]` | Compound "big brain" |
| `ragTopK` | Default 8 |
| `temperature` | |

## Dataset

| Field | Notes |
|-------|-------|
| `id`, `name` | |
| `vectorCollectionName` | e.g. `dataset_{id}` |
| `parseProfileId` | Current active profile |
| `parseProfileVersion` | Bump on re-ingest |
| `chunkCount` | Denormalized |
| `status` | `empty` \| `indexing` \| `ready` \| `error` |

## Source

```ts
// Design stub — TypeScript-shaped for clarity
type Source =
  | { kind: "file"; filename: string; mime: string; storageKey: string; bytes: number }
  | { kind: "url"; url: string; fetchedAt?: string; finalUrl?: string; etag?: string };
```

| Field | Notes |
|-------|-------|
| `id`, `datasetId` | |
| `source` | Discriminated union above |
| `extractStatus` | `pending` \| `ready` \| `failed` |
| `rawArtifactKey` | Extracted text/HTML path |

## ParseProfile

| Field | Notes |
|-------|-------|
| `id`, `name`, `version` | Immutable versions; new version on edit |
| `contentType` | `prose` \| `table` \| `mixed` \| `qa` |
| `chunking` | See `ingestion-parse-assistant.md` |
| `web` | Optional crawl/fetch options |
| `metadata` | Title/section field hints |
| `modelAssistAudit` | Last model id + suggestion summary |

## IngestJob

| Field | Notes |
|-------|-------|
| `id`, `sourceId`, `datasetId` | |
| `parseProfileVersion` | Snapshot at commit time |
| `state` | `queued` \| `extracting` \| `chunking` \| `embedding` \| `done` \| `failed` |
| `error` | User-visible message |
| `stats` | `{ chunks, tokensEmbedded?, durationMs? }` |

## ChatSession / ChatMessage (Phase 1+)

| Field | Notes |
|-------|-------|
| `agentProfileId` | |
| `messages[]` | role, content, `createdAt` |
| `ragHits?` | Optional debug attachment on assistant turns |

## Storage mapping (TBD in scaffold)

| Data | Store |
|------|-------|
| Entities | SQLite (dev) → Postgres (optional prod) |
| Uploads + raw extract | `data/blobs/` or S3 later |
| Vectors | Chroma collection per dataset |