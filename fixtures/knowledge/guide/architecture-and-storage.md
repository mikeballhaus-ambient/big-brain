# Architecture and on-disk storage

**Guide marker:** `FIXTURE-GUIDE-ARCH`

Overview marker: `FIXTURE-OVERVIEW-01`.

## Logical architecture

```text
Browser → Web (Vite or nginx) → API (Fastify) → { SQLite, blobs, Chroma, LLM }
```

The browser **never** talks to Chroma or the LLM container directly. All orchestration goes through the API.

## Compose services (typical)

| Service | Role |
|---------|------|
| **web** | Static UI (prod) |
| **api** | REST, SSE chat, WebSockets for runtime/ingest/train |
| **chroma** | Vector persistence |
| **llm-chat** | vLLM OpenAI `/v1` chat (+ MCP tools on Qwen3) |
| **llm-embed** | vLLM OpenAI `/v1` embeddings (nomic default) |

Dev mode: Chroma + both LLM services in Compose; API + Vite in the dev container (`npm run dev`).

## Storage layers

| Layer | Technology | Holds |
|-------|------------|-------|
| **Metadata** | SQLite under `data/db/` | Datasets, sources, ingest jobs, companion, voices |
| **Blobs** | Files under `data/blobs/` | Uploads, extracts, snapshots |
| **Vectors** | Chroma volume | Embeddings per dataset collection |
| **Models** | `data/models/`, HF cache | Base weights, GGUF, LoRA adapters |

## Key user flows

### Chat with RAG

Supervisor checks Chroma + chat LLM (+ embed for RAG) → load agent → embed query via **llm-embed** → multi-collection search → stream chat from **llm-chat**.

### Approved ingest

Read extract artifact → chunk per profile → embed batch → upsert Chroma → update dataset stats + job row.

## Single-user v1

Logical isolation by `datasetId`. Multi-workspace auth is a later phase.

## Promotion note (developers)

Shared RAG/provider modules may move toward THE-LAB; avoid hard coupling in product-specific UI.

## Orphan cleanup

If datasets were deleted while Chroma still had collections, or migrations dropped job rows:

```bash
npm run data:cleanup-orphans
```

Resets stale voice config paths when needed.