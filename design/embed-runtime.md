# Embed runtime (`llm-embed`)

**Status:** Shipped in compose (paired with `llm-chat`).

## Why two containers

| Service | Compose name | Port (dev publish) | Role |
|---------|----------------|--------------------|------|
| Chat | `llm-chat` | `8081` | `POST /v1/chat/completions`, MCP tool loop |
| Embed | `llm-embed` | `8082` | `POST /v1/embeddings` for ingest + RAG query |

Chat weights (Qwen Instruct) and embed weights (nomic) differ in size and lifecycle. Mixing embed calls into the chat vLLM caused wrong responses and dimension mismatch.

## API env

| Variable | Default (in compose network) |
|----------|------------------------------|
| `LLM_URL` | `http://llm-chat:8081/v1` |
| `EMBED_URL` | `http://llm-embed:8082/v1` |
| `RAG_EMBED_LOCAL` | `0` — when `1`, API uses CPU MiniLM (384-dim) instead of `EMBED_URL` |

`apps/api/src/ingest/embed.ts` always targets **`EMBED_URL`** unless `RAG_EMBED_LOCAL=1`.

## Orchestration

- **Start / stop / restart** from Settings → Runtime applies to **`llm-chat` only** (personality LoRA / merged overlays).
- **`llm-embed`** is started with `npm run dev:infra` or full compose up; no separate UI lifecycle in v1.
- vLLM must pass **`--trust-remote-code`** for `nomic-ai/nomic-embed-text-v1.5` (custom HF architecture).
- Both services share **`bb-hf-cache`** for Hugging Face downloads.

## VRAM

Tune in `runtime/compose/.env`:

- `BB_VLLM_GPU_MEM_UTIL` — chat (`llm-chat`)
- `BB_VLLM_EMBED_GPU_MEM_UTIL` — embed (default `0.18`)
- `BB_EMBED_HF_MODEL` — embed HF id (default nomic)

On tight GPUs, lower chat util before embed, or set `RAG_EMBED_LOCAL=1` and **re-ingest** with 384-dim vectors.

## Re-ingest rule

Changing embed path or dimensions requires **re-ingest** so Chroma vectors match query embeddings.