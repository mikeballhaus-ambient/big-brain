# Model stack (locked direction)

**North star:** Help the user grow a **bigger brain** — compound **datasets** in Chroma, **RAG** in chat, stepped **Grow brain** (Acquire → Ingest → optional Train). The LLM is the **conversational surface**; **facts live in vectors**, not in weights (v1).

## What we optimize for

| Priority | Choice |
|----------|--------|
| **Knowledge** | Ingest, chunk, embed, retrieve — this is the product |
| **Chat** | Clear, honest companion dialogue over retrieved context |
| **Hardware** | Three **VRAM tiers** (ACE-Step-style), same Companion |
| **Not v1 (shipped chat)** | Vision attachments, image generation |
| **Next** | **Tool calling** for user-configured MCP ([`../design/mcp-servers.md`](../design/mcp-servers.md)); prefer Qwen3 Instruct tiers validated for reliable `tool_calls` |

## Locked stack (v1 target)

| Role | Approach | Notes |
|------|----------|--------|
| **Chat (3 variants)** | **Qwen3 Instruct (non-thinking)** on Hugging Face | `light` / `balanced` / `quality` = different size/quant, **not** different personas |
| **Inference engine** | **vLLM** — **`llm-chat`** (chat) + **`llm-embed`** (RAG) | OpenAI `/v1`; GGUF/llama.cpp remains optional alternate |
| **Embeddings (RAG)** | **`llm-embed`** — `nomic-ai/nomic-embed-text-v1.5` (768-dim) | Same for all chat variants; CPU MiniLM fallback via `RAG_EMBED_LOCAL=1` |
| **Weights on disk** | `data/models/` + HF cache volume | Manifest: [`../runtime/manifest/models.json`](../runtime/manifest/models.json) |

Use **Instruct-2507** builds where available — they **do not** emit thinking blocks and behave like classic chat (see Qwen3 docs). Avoid Coder checkpoints for the default Companion.

## Variant ladder (default manifest)

| Variant | HF model (default) | Typical VRAM |
|---------|-------------------|--------------|
| `light` **(v1 default)** | `Vishva007/...-W4A16-AutoRound-AWQ` (4-bit Instruct-2507) | ~4–8 GB |
| `balanced` | `Qwen/Qwen3-8B` (non-thinking) | ~10–14 GB |
| `quality` | `Qwen/Qwen3-8B` (bf16/FP8 on 16 GB) | ~14–16 GB |

Exact pins and quants live in the manifest; swap family in one place if we change our mind.

## vLLM VRAM knobs (compose)

| Env | Default | Purpose |
|-----|---------|---------|
| `BB_VLLM_GPU_MEM_UTIL` | `0.50` | Cap GPU fraction for weights + KV pool (headroom on 16 GB) |
| `BB_VLLM_MAX_MODEL_LEN` | `4096` | Context limit (lower → less KV reservation) |
| `BB_VLLM_MAX_NUM_SEQS` | `1` | Concurrent sequences (Companion = one chat) |
| `BB_VLLM_TOOL_CALL_PARSER` | `hermes` | MCP tools in chat (`--enable-auto-tool-choice`); Qwen3 Instruct uses Hermes-style tool calls |

## Quantization options (vLLM)

The **`--quantization` flag must match the checkpoint** on disk. Swapping quant usually means a **different `BB_CHAT_HF_MODEL`** and a matching flag.

| Style | Typical use | vLLM flag | Notes |
|-------|-------------|-----------|--------|
| **AWQ W4A16** (**default light**) | `Vishva007/Qwen3-4B-Instruct-2507-W4A16-AutoRound-AWQ` | `awq` | ~3.5 GB weights; Instruct-2507 (non-thinking); **compose default** |
| **bf16 / fp16** (fallback) | `Qwen/Qwen3-4B-Instruct-2507` | *(omit `--quantization`)* | Add `--enforce-eager` on 5080 if compile/graph kernels fail |
| **AWQ (official base)** | `Qwen/Qwen3-4B-AWQ` | `awq` | Qwen hub; thinking-capable base — not Instruct-2507 |
| **GPTQ** | GPTQ exports | `gptq` | Same idea as AWQ; pick a vLLM-supported GPTQ build |
| **FP8** | Qwen FP8 checkpoints | `fp8` / model-specific | Smaller weights; **Blackwell** has seen `cutlass_scaled_mm` failures — test before defaulting |
| **KV cache FP8** | Same bf16 weights | `kv_cache_dtype=fp8` (vLLM CLI) | Shrinks **KV**, not weight footprint; optional tuning |

**Not on this path:** GGUF in llama.cpp (alternate engine). **Embeddings** for RAG stay a separate small model (`nomic-embed-text-v1.5` in manifest).

To experiment: set model + add `--quantization <kind>` to **`llm-chat`** `command` in `compose.yml` (or a local override), recreate **`llm-chat`**, watch `docker logs`.

## Why not vision / image gen (for now)

Unified VLMs and Janus-style models dilute **text + RAG** quality and complicate the runtime. Document **PDF/MD/TXT** ingest and URL fetch cover most “bigger brain” inputs. **Vision milestone** is a separate backlog item if users need screenshot/PDF-page understanding later (likely a VLM tier, not the default chat weights).

## GPU ownership — load / unload (required UX)

On a **single consumer GPU**, chat inference and **train profile** jobs must **not** fight for VRAM. Big Brain exposes explicit **runtime modes** (ACE-Step-style: restart without the LM when training).

| Mode | `llm-chat` / `llm-embed` | Typical use |
|------|-------------------------|-------------|
| **Chat + RAG** | Both **loaded** | Daily Companion + ingest/query embed |
| **Ingest-heavy** (optional later) | Chat stopped, embed loaded | Large embed jobs without chat weights (roadmap) |
| **Training** | **Stopped / unloaded** | `docker compose --profile train run …` owns the GPU |
| **Stopped** | **Stopped** | User choice; API + Chroma may still run; chat shows “Start runtime” |

**Planned controls** (Epic A2 — **UI only**, API supervises):

- **Settings → Runtime:** **Start** / **Stop** / **Restart** **`llm-chat`**; no manual `docker` from the user (`llm-embed` via `dev:infra` in v1).
- API: **`POST /runtime/llm/stop|start`** → `operationId` + **WebSocket** progress ([`../design/runtime-orchestration.md`](../design/runtime-orchestration.md)).
- **Before train:** UI runs stop-then-train in one flow; Train pillar uses the same backend paths.
- **After train:** Import + start via UI; WS streams load/ready states.

Chroma and the API **do not** require chat to stay loaded; **chat**, **parse suggest**, and **embed** do. Ingest can queue while **`llm-chat`** is stopped, but **`llm-embed`** must be up (or `RAG_EMBED_LOCAL=1`).

**Not in v1:** Runtime start/stop for **`llm-embed`**; training still expects chat stopped to free VRAM on single-GPU hosts.

## Training / LoRA (later)

Import **merged HF weights or LoRA** into the vLLM layout — not a mandatory GGUF path. See [`training-and-fine-tune.md`](training-and-fine-tune.md).

## Related

- [`gpu-model-tiers.md`](gpu-model-tiers.md) — UX for variant picker
- [`inference-runtime.md`](inference-runtime.md) — `llm-chat` + `llm-embed`
- [`../design/embed-runtime.md`](../design/embed-runtime.md) — embed service env
- [`compound-knowledge.md`](compound-knowledge.md) — additive datasets