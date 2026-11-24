# Docker stack design

**Locked:** Full product runs under **Docker Compose** on **WSL2**.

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
    llm[llm]
  end
  P4100 --> web
  web --> api
  api --> chroma
  api --> llm
```

## Services

### `api`

- **Build:** `apps/api/Dockerfile`
- **Exposes:** `4100` (or only `web` publishes; api internal in prod)
- **Env:** `CHROMA_URL=http://chroma:8000`, `LLM_URL=http://llm:8081/v1`, `DATA_DIR=/data`
- **Volumes:** `/data` (sqlite, blobs)
- **Depends_on:** chroma, llm (with healthcheck)

### `web`

- **Dev:** Node + Vite, proxy `/api` → `api:4100`
- **Prod:** nginx serving `dist/` + proxy API
- **Publishes:** `4100:80` or `4100:5173` (dev)

### `chroma`

- **Image:** `chromadb/chroma` (pinned tag in compose)
- **Volume:** `bb-chroma:/chroma/chroma`
- **Internal:** `8000`

### `llm`

- **Image:** llama.cpp CUDA server build (pin in compose comments)
- **Command:** load chat + embed GGUF from `/models`
- **Volumes:** `./data/models:/models:ro`
- **Deploy:** `resources.reservations.devices` NVIDIA GPU
- **Internal:** `8081` OpenAI API

### `train` (profile `train`, optional)

- **Build:** `runtime/training/Dockerfile` — PyTorch + TRL, Linux only
- **Volumes:** `/data/training`, HF cache
- **GPU:** required
- **Not** started in default `up`

## Healthchecks

| Service | Probe |
|---------|--------|
| chroma | `GET /api/v1/heartbeat` |
| llm | `GET /v1/models` |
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