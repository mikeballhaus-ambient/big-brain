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
| **GPU** | NVIDIA Container Toolkit in WSL; **`llm-chat`** + **`llm-embed`** request GPU |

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
| `llm-chat` | vLLM + CUDA | Chat OpenAI `/v1` |
| `llm-embed` | vLLM + CUDA | Embeddings OpenAI `/v1` |

**Networking:** API uses `http://chroma:8000`, `http://llm-chat:8081/v1`, `http://llm-embed:8082/v1` — not `127.0.0.1` inside containers.

**Volumes:**

| Mount | Purpose |
|-------|---------|
| `./data` → shared | SQLite, blobs, optional synced models |
| `bb-chroma` | Chroma persist |
| `./data/models` | GGUF files (bind from WSL disk) |

## Daily development — `npm run dev` (locked)

Single command from repo root (dev container):

```bash
npm run dev
```

| Piece | Where | Port |
|-------|--------|------|
| Chroma + vLLM | Compose + `compose.dev.yml` | `8000`, `8081`, `8082` on localhost |
| API (Fastify, `tsx watch`) | Host Node | `4101` |
| Web (Vite HMR) | Host Node | **`5174`** (browser) |

Vite proxies `/api` → `http://127.0.0.1:4101`. **`npm run dev`** does not start Vite until `GET /api/v1/health` succeeds (no proxy `ECONNREFUSED` on first load). Dev UI uses **`5174`** so **`npm run docker:up`** (`:4100`) can run in parallel for smoke checks.

### Local data directory (single source of truth)

| Rule | Detail |
|------|--------|
| **Canonical** | Repo root `big-brain/data/` |
| **Dev API** | `scripts/run-dev-api.mjs` sets `DATA_DIR=./data` resolved via `loadEnv()` to that root — **not** `apps/api/data/` |
| **Compose** | `HOST_DATA_DIR` → container `/data` (same tree on the host) |

SQLite (app DB + companion/voice rows), blobs, and voice **artifact dirs** under `data/training/` and `data/models/` live under **`data/`** only. Legacy `companion.json` and `training/voice-*.json` are one-time seeds when SQLite rows are missing. An older dev mistake put the same tree under `apps/api/data/` when the API was run with cwd `apps/api/`. On startup, the API **merges** any leftover legacy tree into canonical `data/` and **deletes** `apps/api/data/`. One-shot: `npm run data:consolidate`.

**Do not** create or commit `apps/api/data/` — it is gitignored and will be removed automatically.

Infra only: `npm run dev:infra` / `npm run dev:infra:down`.

## Prod-like smoke — `npm run docker:up`

Built `api` + nginx `web` images; static UI, no HMR. Use before release checks or when you are not editing UI/API source.

| Profile | Behavior |
|---------|----------|
| `npm run docker:up` | Full `--profile app`: chroma, llm, api, web (nginx) |
| `compose.dev.yml` | Overlay with localhost Chroma/LLM ports for host-run dev |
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

Fine-tune runs **inside WSL Docker** (`--profile train`), not on native Windows. Inference stays in **`llm-chat`** (and **`llm-embed`** for RAG). See [`training-and-fine-tune.md`](training-and-fine-tune.md).