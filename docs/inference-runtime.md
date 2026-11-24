# Inference & embedded runtime

**Decision (locked):** Big Brain is **self-contained** and runs **in Docker on WSL2**. The user does **not** run LM Studio, manual Chroma, or native Windows npm for the stack. One command (`docker compose up` from WSL) brings up **API + web + Chroma + LLM** (ACE-Step-style ownership, Vue UI—not Gradio).

## What “embedded” means

| Capability | Embedded how |
|------------|----------------|
| **HTTP API** | Node Fastify (`apps/api`) — single orchestration entry |
| **Web UI** | Vue served by API in prod; Vite dev proxy in dev |
| **Vector DB** | **Chroma** — `chroma` compose service, volume `bb-chroma` |
| **Chat + embed** | **`llm` service** — llama.cpp server image, GGUF in `data/models/` |
| **SQLite + blobs** | `data/db/`, `data/blobs/` on disk |
| **Ingest jobs** | In-process queue v1; optional Redis only inside compose later |

**Inside Docker:** API uses `http://chroma:8000`, `http://llm:8081/v1`. The browser only hits **published** `localhost:4100` (web). See [`../design/docker-stack.md`](../design/docker-stack.md).

## Orchestration

**Docker Compose on WSL2** is the supervisor— not Node spawning host processes.

```mermaid
flowchart LR
  subgraph host [Host]
    Browser[Browser :4100]
  end
  subgraph compose [Docker]
    Web[web]
    API[api]
    Chroma[chroma]
    LLM[llm]
  end
  subgraph vol [Volumes]
    Data[data]
    Models[GGUF]
    Vec[bb-chroma]
  end
  Browser --> Web
  Web --> API
  API --> Chroma
  API --> LLM
  API --> Data
  Chroma --> Vec
  LLM --> Models
```

## Model lifecycle (ACE-like)

| Concern | Approach |
|---------|----------|
| **Config** | `.env` + Settings → **Runtime** page (model paths, context, GPU layers) |
| **Download** | First-run or “Download models” in UI; Hugging Face URLs pinned in config manifest |
| **Chat model** | One default GGUF (e.g. 7B–9B instruct class) |
| **Embed model** | Separate smaller GGUF **or** dedicated embed endpoint on same server if supported |
| **VRAM** | Tier table in docs (like ACE GPU compatibility): warn/block incompatible pairs |
| **Upgrades** | User replaces files under `data/models/` and restarts |

No model picker zoo in v1—**one companion stack** per install. Optional advanced: second profile for “ingest suggest only” on CPU.

## Why llama.cpp server (default)

- OpenAI-compatible `/v1/chat/completions` and `/v1/embeddings`
- GGUF matches your existing export path from training spikes
- Linux CUDA image in **`llm`** container (WSL2 + NVIDIA Container Toolkit)
- Alternative backends (later): vLLM sidecar container in same compose network

## Chroma (embedded)

- **`chroma` service** in compose — not a manual CLI on the host
- API reaches Chroma over Docker network
- Setup: [`docker-wsl-setup.md`](docker-wsl-setup.md), [`dev-environments.md`](dev-environments.md)

## Settings UI rename

| Old concept | New concept |
|-------------|-------------|
| Provider / `api_base` | **Runtime status** (running / stopped / error) |
| External LM Studio | **Removed from default path** |
| Model ids | **Bundled manifest** + paths on disk |

Optional **expert override** env: `BIG_BRAIN_LLM_URL` for debugging only—not supported in guided UX.

## Gradio

**Not** the product UI. Optional future **engineer** attach to a Python sidecar for model experiments—out of scope for v1.

## Failure modes

| Symptom | UX |
|---------|-----|
| LLM won't start | Runtime panel: VRAM / missing GGUF / port in use |
| Chroma down | “Knowledge index offline” — retry start |
| Embed + chat OOM | Suggest smaller embed model or CPU offload in tier doc |

## Relation to rag-lora track

Reuse **prompt assembly**, chunk metadata, and provider **client shape**—but wire `api_base` to **localhost supervisor port**, not LM Studio.