# Training & fine-tune on Windows

**Short answer:** Big Brain on **native Windows** is designed for **embedded inference + RAG**. That path is well supported. **On-GPU SFT/LoRA inside the same Windows app** is **not** a v1 goal—and on Windows it is often **slow or unsupported** for modern architectures (Triton, `causal-conv1d`, etc.). Plan training **out-of-band** (WSL2, Linux container, or cloud) and **import weights** into **`llm-chat`** (HF merge, LoRA adapters, or GGUF—**format follows the chosen inference engine**, not a fixed GGUF rule).

## Two different workloads

| Workload | What it does | Windows (native) | In Big Brain v1 |
|----------|----------------|------------------|-----------------|
| **RAG ingest** | Chunk → **embed** (inference) → Chroma | OK — embed runs on **llama-server** | **Core product** |
| **Chat** | Completion (inference) | OK — **llama-server** + CUDA | **Core product** |
| **Behavior SFT/LoRA** | Backprop on HF weights | **Poor** — missing kernels / slow fallbacks | **Later, optional** |
| **Merge / export weights** | Combine adapter → on-disk artifact | Mixed — WSL/Docker train worker | **Import only** in app |

Your concern about “no optimization and unsupported tools” applies mainly to **training**, not to running embedded inference in Docker for chat and embeddings.

## What “training” means in the UI (product language)

| User says | What we actually do | Windows? |
|-----------|---------------------|----------|
| “Train the agent on my docs” | **Ingest & index** (RAG) | Yes |
| “Make it answer more like our style” | **System prompt** + optional **SFT/LoRA** | LoRA: prefer **not** native Windows |
| “Compound more datasets” | Attach more Chroma collections | Yes |

The configuration screens should say **ingest / index**, not “train,” unless we mean **behavior fine-tune (advanced)** with a clear warning.

## Windows training reality (from our spikes)

On **native Windows** with Qwen-class hybrid models, expect:

- No **Triton** → flash-attention / some fast paths unavailable
- **`causal-conv1d`** often missing for current PyTorch+CUDA combos → slow PyTorch fallbacks
- Training may **run** but is **much slower** and frustrating on a single 17 GB GPU

**Historical spike (not product default):** parent-workspace rag-lora train notes — useful for **job shape**, not for mandating GGUF or a specific base model.

Big Brain should **not** embed TRL training in the Node supervisor on Windows.

## Recommended architecture when fine-tune ships

```mermaid
flowchart LR
  subgraph compose [Docker on WSL2]
    API[api]
    LLM[llm]
    Chroma[chroma]
    Train[train profile]
  end
  API --> LLM
  API --> Chroma
  API -.->|SFT JSONL| Train
  Train -.->|GGUF to volume| LLM
```

| Piece | Where it runs |
|-------|----------------|
| Daily use | **Docker compose** on WSL (`api`, `llm-chat`, `llm-embed`, `chroma`, `web`) |
| Build `train.jsonl` | `api` container / shared `data/` volume |
| LoRA / SFT | **`docker compose --profile train`** — Linux PyTorch in container |
| New weights | Artifacts in `data/models/` (or HF cache) → restart **`llm-chat`** (LoRA overlay) |

**Not in scope:** Native Windows training outside Docker.

## Fine-tune feature (future) — safe design

1. **Export traces** — API writes `data/training/exports/*.jsonl` (SFT format like L7).
2. **External worker** — documented script / compose profile `training-worker` (WSL bash or Docker).
3. **Import manifest** — user points Runtime at new weights/adapters; behavior depends on chosen engine (e.g. vLLM LoRA vs merged snapshot).
4. **Health** — show “Training worker not configured” if WSL/Docker path missing; **RAG still works**.

## Inference optimization on Windows (this *is* supported)

| Lever | Notes |
|-------|--------|
| **GGUF quant** | q4_K_M / q8_0 trade quality vs VRAM |
| **GPU layers** | `n_gpu_layers` in Runtime config |
| **Smaller embed model** | Dedicated small embed GGUF — frees VRAM for chat |
| **Context limits** | Cap RAG `top_k` and chunk size |

These are **runtime** knobs, not training.

## Same Docker host for inference and training

The **entire product** runs on WSL2 Docker. Training uses an extra compose profile—not a separate machine.

| Command | Use |
|---------|-----|
| `docker compose up` | Inference stack |
| `docker compose --profile train run train ...` | LoRA/SFT job → GGUF on shared volume |
| Scripts in `runtime/training/` | Wrappers porting rag-lora WSL patterns into the train image |

## v1 commitment

| In v1 | Out of v1 |
|-------|-----------|
| Docker stack on WSL (llm + chroma + api) | Native Windows stack or in-app Windows GPU LoRA |
| Ingest, parse copilot, RAG chat | Mandatory fine-tune wizard |
| Docs for optional WSL train + GGUF import | Triton-dependent train in Node child process |

## Related docs

- [`companion-voice-lora.md`](companion-voice-lora.md) — conversational voice SFT (seed JSONL, `npm run train:build-sft`)
- [`inference-runtime.md`](inference-runtime.md) — embedded LLM (inference)
- [`dev-environments.md`](dev-environments.md) — Tier 1 Windows vs WSL
- [`vision.md`](vision.md) — Phase 4 behavior tuning