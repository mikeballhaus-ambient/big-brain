# Data model (logical)

> IDs are UUID strings unless noted. **Implemented (v1 slice):** `Dataset`, `Source`, ingest jobs in SQLite; **Companion** `datasetIds` in SQLite `companion_profile` — see `apps/api/src/db/companion-db.ts` and `companion-store.ts`.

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
| `chatModelVariantId` | `light` \| `balanced` \| `quality` — resolves manifest ([`gpu-model-tiers.md`](gpu-model-tiers.md)) |
| `chatModelPath` | Resolved on-disk path or mount id (display; engine-specific) |
| `embedModelPath` | Separate embed weights (one embed model for all chat variants) |

> **Schema drift:** `packages/shared` may still name fields `chatGgufPath` / `embedGgufPath` until Runtime (A2); semantics are **engine-agnostic paths**, not “must be GGUF.”
| `llmNGpuLayers` | CUDA offload |
| `chatMaxTokens` | |
| `embeddingMaxChars` | Safety cap per chunk |
| `enableThinking` | Default false |
| `expertLlmUrlOverride` | Optional debug only |

Internal (not user-edited in v1): `chromaUrl`, `llmUrl` → localhost ports from supervisor.

## AgentProfile

**v1 product:** One logical companion (`companion` id or similar). The UI has **no** multi-agent picker; users grow knowledge via datasets. API shape stays `AgentProfile` for RAG + prompts.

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
// Implemented: packages/shared SourceSchema — kind file | url | sqlite
```

| `kind` | Storage | Extract |
|--------|---------|---------|
| `file` | `data/blobs/sources/{id}/extract.txt` (`.txt`/`.md` immediate; `.pdf`/`.doc`/`.docx` raw + extract) | `ready` when extract succeeds |
| `url` | same as file extract path | immediate `ready` on fetch |
| `sqlite` | `data/blobs/sources/{id}/database.sqlite` (or `.db`) + `sqlite_schema_json` on row | `pending` until per-table build-ingest-text; join inference **parked** |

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

**v1 UI:** sessions persist in the **browser** via **Dexie** (`BigBrainChat` IndexedDB) — tabs + deep link `/chat/:sessionId`. API session CRUD is backlog until server sync is needed.

**Implemented (v1 slice):** `Dataset` + `Source` rows in SQLite; `IngestJob` (`queued` \| `running` \| `done` \| `failed`, `error_message`, `stats_chunks`); raw extract under `data/blobs/sources/{id}/extract.txt`; URL fetch via `docs/security.md` SSRF rules.

## Storage mapping (v1)

| Data | Store |
|------|-------|
| Datasets, sources, ingest jobs | SQLite `data/db/big-brain.sqlite` |
| MCP server configs | SQLite `mcp_servers` (one-time seed from `data/mcp-servers.json`) |
| ECAN lab + sub-agent policy | SQLite `ecan_lab_policy` (seed from `data/ecan-lab.json`) |
| Signed competence catalog | SQLite `ecan_competence_catalog` (seed: repo bundled JSON or `data/competence-catalog.json`) |
| Companion profile | SQLite `companion_profile` (seed from `data/companion.json`) |
| Voice registry | SQLite `voice_registry` (seed from `data/training/voices-registry.json`) |
| Voice training config | SQLite `voice_training_config` (seed from `data/training/voice-config.json`) |
| Uploads + raw extract | `data/blobs/` |
| Vectors | Chroma collection per dataset |