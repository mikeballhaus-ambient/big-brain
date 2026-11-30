# Docker stack design

**Locked:** Full product **runtime** runs under **Docker Compose** on **WSL2**. Product **development** is in the dev container — [`../docs/devcontainer.md`](../docs/devcontainer.md).

## Service topology

```mermaid
flowchart LR
  subgraph publish [Host localhost]
    P4100[":4100"]
  end
  subgraph net [compose network big-brain]
    web[web]
    api[api]
    chroma[chroma]
    llmChat[llm-chat]
    llmEmbed[llm-embed]
  end
  P4100 --> web
  web --> api
  api --> chroma
  api --> llmChat
  api --> llmEmbed
```

## Services

### `api`

- **Build:** `apps/api/Dockerfile`
- **Exposes:** `4100` (or only `web` publishes; api internal in prod)
- **Env:** `CHROMA_URL`, `LLM_URL` → `llm-chat`, `EMBED_URL` → `llm-embed`, `DATA_DIR=/data`
- **Volumes:** `/data` (sqlite, blobs)
- **Depends_on:** chroma, `llm-chat`, `llm-embed` (healthchecks)

### `web`

- **Dev (`npm run dev`):** Vite on host `:5174`, proxy `/api` → host API `:4101`
- **Prod:** nginx serving `dist/` + proxy API
- **Publishes (prod):** `4100:80`

### `chroma`

- **Image:** `chromadb/chroma` (pinned tag in compose)
- **Volume:** `bb-chroma:/chroma/chroma`
- **Internal:** `8000`

### `llm-chat`

- **Image:** `vllm/vllm-openai` — manifest chat variant (Qwen3 Instruct default)
- **GPU:** primary VRAM consumer (`BB_VLLM_GPU_MEM_UTIL`)
- **Internal:** `8081` — chat + tools only

### `llm-embed`

- **Image:** `vllm/vllm-openai` — manifest embed model (nomic default)
- **GPU:** small slice (`BB_VLLM_EMBED_GPU_MEM_UTIL`)
- **Internal:** `8082` — `/v1/embeddings` only  
See [`embed-runtime.md`](embed-runtime.md).

### `train` (profile `train`, optional)

- **Build:** `runtime/training/Dockerfile` — PyTorch + TRL, Linux only
- **Volumes:** `/data/training`, HF cache
- **GPU:** required
- **Not** started in default `up`

## Healthchecks

| Service | Probe |
|---------|--------|
| chroma | `GET /api/v1/heartbeat` |
| llm-chat, llm-embed | `GET /v1/models` |
| api | `GET /api/v1/runtime/status` |

## Security (containers)

- No Chroma/LLM ports published to host except via API (default: only `web`/`api` on 4100)
- SSRF fetch runs **inside `api`** — still apply `docs/security.md`

## File layout (scaffold)

```
runtime/compose/
  compose.yml
  compose.dev.yml
  compose.train.yml   # profile train
  .env.example
apps/api/Dockerfile
apps/web/Dockerfile
```

## Supervisor role change

With full Docker, **Compose** is the supervisor—not Node spawning subprocesses.

- `packages/runtime` becomes **health aggregation** + optional **local dev** fallback only
- `GET /runtime/status` probes Chroma + LLM over Docker DNS names