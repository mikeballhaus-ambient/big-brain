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
    Llama[llm]
  end
  subgraph store [data/ on disk]
    Meta[(SQLite)]
    Blobs[Uploads and extracts]
    Vec[(Chroma persist)]
    Models[(GGUF)]
  end
  Browser --> WebSvc
  WebSvc --> API
  API --> Chroma
  API --> Llama
  API --> Meta
  API --> Blobs
  Chroma --> Vec
  Llama --> Models
```

## Components

| Component | Responsibility |
|-----------|----------------|
| **Compose stack** | `runtime/compose/` — chroma, llm, api, web; GPU on `llm` |
| **Web app** | Chat, dataset wizard, **runtime** settings, job status |
| **API** | CRUD, chat SSE, ingest, fetch, parse suggest — **only** public backend |
| **Ingest worker** | Extract, chunk, embed via **embedded** `/v1/embeddings`, upsert Chroma |
| **Fetch service** | SSRF-safe URL fetch; HTML → main content |
| **Parse suggester** | Chat completion via **embedded** `/v1/chat/completions` |
| **LLM client** | Internal OpenAI-compatible client (no user-supplied `api_base` in default mode) |
| **Vector adapter** | Collection per `datasetId`; metadata for multi-dataset RAG |

## Deployment sketch

| Mode | Command | Notes |
|------|---------|-------|
| **Default (WSL)** | `docker compose up` | From `runtime/compose/` |
| **Dev hot reload** | `compose.dev.yml` overlay | Bind-mount sources |
| **Host browser** | `http://localhost:4100` | Published from Windows or WSL |

Chroma and LLM are **not** published to the host by default—only the web/API port.

## Key flows

### Chat with RAG

1. Supervisor confirms Chroma + LLM healthy
2. Load agent profile + attached datasets
3. Embed query via embedded LLM
4. Query dataset collections → top-k hits
5. Build RAG messages → stream chat completion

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