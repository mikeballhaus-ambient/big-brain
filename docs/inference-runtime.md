# Inference & embedded runtime

**Decision (locked):** Big Brain is **self-contained** and runs **in Docker on WSL2**. The user does **not** run LM Studio, manual Chroma, or native Windows npm for the stack. One command (`docker compose up` from WSL) brings up **API + web + Chroma + LLM** (ACE-Step-style **ownership** of the stack—Vue UI, not Gradio).

**Not locked (user + product):** **GGUF**, **llama.cpp**, or any single weight format. Those came from **early spike / LM Studio habits**, not from a stated Big Brain requirement. The requirement is **embedded inference in Compose**: **`llm-chat`** for OpenAI **`/v1/chat/completions`** and **`llm-embed`** for **`/v1/embeddings`** (split vLLM services — see [`../design/embed-runtime.md`](../design/embed-runtime.md)).

## What “embedded” means

| Capability | Embedded how |
|------------|----------------|
| **HTTP API** | Node Fastify (`apps/api`) — single orchestration entry |
| **Web UI** | Vue served by API in prod; Vite dev proxy in dev |
| **Vector DB** | **Chroma** — `chroma` compose service, volume `bb-chroma` |
| **Chat** | **`llm-chat`** — vLLM + GPU (manifest chat variant) |
| **Embed** | **`llm-embed`** — vLLM + GPU (manifest embed model); see [`../design/embed-runtime.md`](../design/embed-runtime.md) |
| **SQLite + blobs** | `data/db/`, `data/blobs/` on disk |
| **Ingest jobs** | In-process queue v1; optional Redis only inside compose later |

**Inside Docker:** API uses `http://chroma:8000`, `http://llm-chat:8081/v1`, `http://llm-embed:8082/v1`. The browser only hits **published** `localhost:4100` (web). See [`../design/docker-stack.md`](../design/docker-stack.md).

## Inference engine (to choose with user)

| Concern | Requirement | Examples (not commitments) |
|---------|-------------|----------------------------|
| **API shape** | OpenAI `/v1` for chat (+ multimodal messages when VLM is chosen) | vLLM, llama-server, … |
| **Weights** | Downloaded/stored under product control; manifest in `runtime/manifest/models.json` | **Hugging Face** snapshots, optional **LoRA** adapters, **or** GGUF if engine needs it |
| **Variants** | Three chat tiers (`light` / `balanced` / `quality`) — ACE-Step-style VRAM ladder | Different HF repos or quants per tier |
| **Training import** | Out-of-band train → **import artifact** into `data/` → restart **`llm-chat`** (LoRA overlay) | Merged HF weights, LoRA on vLLM, or GGUF—depends on chosen engine |

**ACE-Step analogy:** use a **fast GPU backend** (they use **vLLM** for the LM planner where VRAM allows) and **tiered model sizes**—not “must be GGUF.”

**`llm-chat`** runs **vLLM** with the manifest chat variant (default **Qwen3 Instruct AWQ**). **`llm-embed`** runs the manifest embed model (default **nomic-embed-text-v1.5**, `--trust-remote-code`, **2048** max tokens). First start can take several minutes (download + load). After chat `/v1/models` responds, the API issues a one-token **warmup completion** (see `apps/api/src/llm/warmup.ts`).

**MCP tools:** **`llm-chat`** passes `--enable-auto-tool-choice` and `--tool-call-parser hermes` (Qwen3). Recreate after changing those flags: `npm run dev:infra` or `docker compose ... up -d --force-recreate llm-chat`.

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
    LLMChat[llm-chat]
    LLMEmbed[llm-embed]
  end
  subgraph vol [Volumes]
    Data[data]
    Models[model weights]
    Vec[bb-chroma]
  end
  Browser --> Web
  Web --> API
  API --> Chroma
  API --> LLMChat
  API --> LLMEmbed
  API --> Data
  Chroma --> Vec
  LLMChat --> Models
  LLMEmbed --> Models
```

## Model lifecycle (ACE-like tiers)

| Concern | Approach |
|---------|----------|
| **Config** | `.env` + Settings → **Runtime** (variant, VRAM hints, restart) |
| **Download** | First-run or “Download models” from manifest (HF ids, checksums) |
| **Chat model** | **Three variants** — **Qwen3 Instruct (text)** per [`model-stack.md`](model-stack.md) |
| **Embed model** | **`llm-embed`** — dedicated vLLM service (nomic default, 768-dim) |
| **VRAM** | [`gpu-model-tiers.md`](gpu-model-tiers.md) + manifest `minVramGb` |
| **Upgrades** | New weights or adapters on disk → recreate **`llm-chat`** / **`llm-embed`** as needed |

**Not** a persona zoo: one Companion identity. **Is** a hardware-appropriate **base model** picker.

## What we explicitly dropped from the default path

| Old spike habit | Big Brain product |
|-----------------|-------------------|
| **LM Studio** on host | **No** — not the runtime |
| **GGUF as mandatory** | **No** — optional if engine is llama.cpp |
| **rag-lora spike as model choice** | **No** — patterns only; base VLM chosen fresh |

Optional **expert override** env: `LLM_URL` for debugging—not guided UX.

## Chroma (embedded)

- **`chroma` service** in compose — not a manual CLI on the host
- API reaches Chroma over Docker network
- Setup: [`docker-wsl-setup.md`](docker-wsl-setup.md), [`dev-environments.md`](dev-environments.md)

## Settings UI

| Old concept | New concept |
|-------------|-------------|
| Provider / `api_base` | **Runtime status** + **chat variant** |
| External LM Studio | **Removed** |
| Model ids | **Manifest** (`hfRepo`, `variantId`, optional on-disk layout) |

## Failure modes

| Symptom | UX |
|---------|-----|
| LLM won't start | Runtime: VRAM / missing weights / port in use |
| Chroma down | “Knowledge index offline” |
| Embed + chat OOM | Smaller chat variant or offload tier doc |

## Portable patterns from other repos

Reuse **RAG prompt shape**, chunk metadata, and **OpenAI client** in the API—wire chat to **`http://llm-chat:8081/v1`**, embeddings to **`http://llm-embed:8082/v1`**, not to LM Studio.