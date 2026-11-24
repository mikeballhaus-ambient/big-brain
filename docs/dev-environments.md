# Dev environments

**Decision (locked):** Big Brain runs **entirely in Docker**, launched from **WSL2**. Windows hosts the browser (and optional GPU driver); **do not** run the stack natively on Windows for product dev or daily use.

**Prereq guide:** [`docker-wsl-setup.md`](docker-wsl-setup.md)

## Default: Docker Compose on WSL2

| Piece | How |
|-------|-----|
| **Terminal** | WSL2 (Ubuntu recommended) |
| **Docker** | Docker Desktop with **WSL integration** enabled, or `dockerd` in WSL |
| **Repo** | `~/projects/big-brain` — **not** `/mnt/c/...` for `data/models` (slow/large I/O) |
| **Start** | `docker compose up` from `runtime/compose/` (or root script `npm run docker:up`) |
| **Browser** | Windows or WSL: `http://localhost:4100` (published API + web) |
| **GPU** | NVIDIA Container Toolkit in WSL; `llm` service requests GPU |

```mermaid
flowchart TB
  subgraph win [Windows host]
    Browser[Browser localhost:4100]
    GPU[GPU driver]
  end
  subgraph wsl [WSL2]
    Docker[Docker engine]
  end
  subgraph compose [big-brain compose]
    Web[web / static]
    API[api]
    Chroma[chroma]
    LLM[llama-server]
  end
  Browser --> Docker
  GPU --> Docker
  Docker --> compose
  API --> Chroma
  API --> LLM
```

## What is **not** the default path

| Path | Status |
|------|--------|
| Native Windows `npm run dev` + supervisor spawning local binaries | Deprecated — docs only for emergency debug |
| LM Studio / manual Chroma | Not used |
| `/mnt/c/...` bind mounts for GGUF + Chroma persist | Discouraged — use WSL ext4 path |

## Compose services (v1 target)

See [`../design/docker-stack.md`](../design/docker-stack.md).

| Service | Image / build | Role |
|---------|----------------|------|
| `api` | Build `apps/api` | Fastify, ingest, chat, health |
| `web` | Build `apps/web` or nginx static | Vue UI |
| `chroma` | `chromadb/chroma` | Vectors; volume `bb-chroma` |
| `llm` | llama.cpp server image + CUDA | Chat + embed OpenAI `/v1` |

**Networking:** API uses `http://chroma:8000`, `http://llm:8081/v1` — not `127.0.0.1` inside containers.

**Volumes:**

| Mount | Purpose |
|-------|---------|
| `./data` → shared | SQLite, blobs, optional synced models |
| `bb-chroma` | Chroma persist |
| `./data/models` | GGUF files (bind from WSL disk) |

## Dev vs prod compose

| Profile | Behavior |
|---------|----------|
| `docker compose up` | Prod-like: built images, static web |
| `docker compose -f compose.yml -f compose.dev.yml up` | Bind-mount `apps/*`, hot reload API + Vite via `web` dev service |
| `docker compose --profile train up` | Optional training worker (Linux PyTorch) — see `training-and-fine-tune.md` |

## Commands (planned)

```bash
# From WSL, repo root
cp runtime/compose/.env.example runtime/compose/.env
docker compose -f runtime/compose/compose.yml up -d --build
curl -s http://localhost:4100/api/v1/runtime/status
```

Root `package.json` may wrap: `docker:up`, `docker:down`, `docker:logs`.

## Phase 1 scaffold deliverable

- Compose brings up **api + chroma + llm** (llm may be stub/health mock until GGUF mounted)
- `GET /api/v1/runtime/status` reflects container health
- README: clone in WSL, enable GPU, first `docker compose up`

## Training on the same stack

Fine-tune runs **inside WSL Docker** (`--profile train`), not on native Windows. Inference stays in the `llm` service. See [`training-and-fine-tune.md`](training-and-fine-tune.md).