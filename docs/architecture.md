# Architecture

**Deployment model:** **Fully embedded in Docker on WSL2** — API, web, Chroma, and LLM are compose services. Details: [`inference-runtime.md`](inference-runtime.md), [`dev-environments.md`](dev-environments.md).

## System context

```mermaid
flowchart TB
  subgraph docker [Docker Compose - WSL2]
    Browser[Browser on host]
    WebSvc[web]
    API[api]
    Chroma[chroma]
    LLMChat[llm-chat]
    LLMEmbed[llm-embed]
  end
  subgraph store [data/ on disk]
    Meta[(SQLite)]
    Blobs[Uploads and extracts]
    Vec[(Chroma persist)]
    Models[(HF weights)]
  end
  Browser --> WebSvc
  WebSvc --> API
  API --> Chroma
  API --> LLMChat
  API --> LLMEmbed
  API --> Meta
  API --> Blobs
  Chroma --> Vec
  LLMChat --> Models
  LLMEmbed --> Models
```

## Components

| Component | Responsibility |
|-----------|----------------|
| **Compose stack** | `runtime/compose/` — chroma, **llm-chat**, **llm-embed**, api, web; GPU on both LLM services |
| **Web app** | Chat, dataset wizard, **runtime** settings, job status |
| **API** | CRUD, chat SSE, **WebSocket orchestration** (runtime, ingest, train), fetch, parse suggest, **MCP client** — **only** public backend; drives Docker/compose for **`llm-chat`** (start/stop) and `train` |
| **Ingest worker** | Extract, chunk, embed via **`llm-embed`** `/v1/embeddings` (or CPU MiniLM when `RAG_EMBED_LOCAL=1`), upsert Chroma |
| **Fetch service** | SSRF-safe URL fetch; HTML → main content |
| **Parse suggester** | Chat completion via **embedded** `/v1/chat/completions` |
| **LLM client** | Internal OpenAI-compatible client (no user-supplied `api_base` in default mode) |
| **Vector adapter** | Collection per `datasetId`; metadata for multi-dataset RAG |

## Deployment sketch

| Mode | Command | Notes |
|------|---------|-------|
| **Default (WSL)** | `docker compose up` | From `runtime/compose/` |
| **Dev hot reload** | `npm run dev` + `compose.dev.yml` | Host Vite `:5174` + tsx API; Compose runs Chroma + **llm-chat** + **llm-embed** |
| **Host browser** | `http://localhost:4100` | Published from Windows or WSL |

Chroma and LLM ports are published in **dev** overlay (`compose.dev.yml`); prod stack publishes web/API only unless overridden.

## Key flows

### Chat with RAG

1. Supervisor confirms Chroma + chat LLM healthy (embed for RAG when not using local MiniLM)
2. Load agent profile + attached datasets
3. Embed query via embedded LLM
4. Query dataset collections → top-k hits
5. Build RAG messages → stream chat completion
6. If MCP enabled → tool loop with **P4 audit** (allowlist, zero-spawn) → stream answer
7. **ECAN reference** (`BB_ECAN_REFERENCE=1`): CCP compile (orchestrator or `BB_COMPACT_COMPILER` P0), P4 audit, OWM + NCP-E metrics, optional high-assurance MCP catalog — [`ecan-mapping.md`](ecan-mapping.md)

### Ingest (approved)

1. Source → extract artifact on disk
2. Apply **ParseProfile** → chunks
3. Embed batch → Chroma upsert
4. Update dataset stats in SQLite

## Boundaries

- **Browser** never calls Chroma or llama-server directly
- **Ingestion copilot** does not write vectors until user **Approve & ingest**
- **External LLM hosts** (LM Studio, cloud) — debug override only, not product path
- **Gradio** — not part of product shell

## Promotion path to THE-LAB

Portable modules: chunk pipeline, RAG prompt builder, ingest job interface — wired to **embedded** localhost clients instead of LM Studio.