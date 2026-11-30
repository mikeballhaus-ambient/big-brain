# Runtime, LLM, and models

**Guide marker:** `FIXTURE-GUIDE-RUNTIME`

## Embedded inference

Big Brain targets **self-contained Docker on WSL2** — not LM Studio or ad-hoc cloud keys for the default path.

| Service | Role |
|---------|------|
| **`llm-chat`** | `POST /v1/chat/completions` (streaming), MCP tool loop |
| **`llm-embed`** | `POST /v1/embeddings` (ingest + RAG query) |

Default dev wiring: API uses `CHROMA_URL`, `LLM_URL` (chat **8081**), and `EMBED_URL` (embed **8082**) via Docker host ports (`scripts/run-dev-api.mjs`). Compose default **`RAG_EMBED_LOCAL=0`** (nomic on GPU); set `1` only for CPU MiniLM (384-dim, re-ingest required).

## Model manifest

Weights and ids are listed in `runtime/manifest/models.json`. **Settings → Runtime → Verify manifest** checks that configured models exist locally or can be pulled.

**Tiers** (concept): lighter vs balanced vs quality — VRAM tradeoffs. Product may ship a default small instruct model for 4096 context on consumer GPUs.

## First LLM start

- Pull/load can take **several minutes**.
- API may run a **one-token warmup** after `/v1/models` responds so the first user message is not paying full cold-start alone.
- Until Runtime is green, chat send stays disabled.

## Context limits and truncation

Default vLLM context is often **4096** tokens (`BB_VLLM_MAX_MODEL_LEN` in `runtime/compose/.env`). The window fills quickly with RAG excerpts, MCP tool definitions, voice description, and history.

**Symptoms:** LLM error 400 (context length); answer cuts off mid-sentence.

**Mitigations:**

1. New chat; fewer datasets in Knowledge; shorten thread.
2. On **16 GB** VRAM: try `BB_VLLM_MAX_MODEL_LEN=8192` and `BB_VLLM_GPU_MEM_UTIL=0.65`, then **Restart LLM** (Runtime).
3. Balanced/quality tier when hardware allows (manifest).

## vLLM and LoRA voices

Train profile builds adapters under `data/models/voices/{id}/`. **Install** merges or registers with vLLM; **Use in chat** sets active voice on the agent.

**Merged** full-weight snapshots exist for high-VRAM debugging; **adapter** mode is the default for LoRA on AWQ base.

## GPU expectations

- **Inference:** NVIDIA GPU strongly recommended for acceptable latency.
- **Train:** Docker train compose profile; artifacts may be **root-owned** inside containers — `chown` if delete fails (see troubleshooting).

## Environment variables (common)

| Variable | Purpose |
|----------|---------|
| `DATA_DIR` | Root for db, blobs, models |
| `PORT` | API port (4101 dev) |
| `CHROMA_URL` | Vector service |
| `LLM_URL` | Chat OpenAI base (`llm-chat`) |
| `EMBED_URL` | Embed OpenAI base (`llm-embed`) |
| `RAG_EMBED_LOCAL` | `0` = GPU nomic; `1` = CPU MiniLM in API |
| `INFERENCE_ENGINE` | e.g. `vllm` |
| `ORCHESTRATION_ENABLED` | Docker control from API |
| `BB_VLLM_MAX_MODEL_LEN` | vLLM context window (compose `.env`) |
| `BB_VLLM_GPU_MEM_UTIL` | GPU memory fraction for weights + KV cache |

## Orchestration WebSocket

Runtime and long jobs may push status over WebSockets so the UI updates without polling.

## External LLM override

Debug-only product path — not the default embedded experience. Ingest and chat assume **`llm-chat`** and **`llm-embed`** (or `RAG_EMBED_LOCAL=1`) are healthy.