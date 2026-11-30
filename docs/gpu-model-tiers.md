# GPU tiers and chat model variants

Big Brain ships **one Companion** (no persona picker) but **three chat model variants** — same product idea as [ACE-Step 1.5 LM sizes](https://ace-step.github.io/ACE-Step-1.5/en/GPU_COMPATIBILITY) (0.6B / 1.7B / 4B): users pick the **capacity** that fits their GPU, not a different agent.

## What the user chooses

| Variant ID | Label | Typical VRAM | Role |
|------------|-------|--------------|------|
| `light` | Light | **6–10 GB** | Smallest **text instruct** tier (e.g. Qwen3-4B-Instruct); fast chat + room for embed |
| `balanced` | Balanced | **10–16 GB** | Default for RAG-backed answers (e.g. Qwen3-8B, non-thinking) |
| `quality` | Quality | **16 GB+** | Best quant / dtype for chat on a 16 GB GPU |

Exact filenames and Hugging Face pins live in [`../runtime/manifest/models.json`](../runtime/manifest/models.json). **Embed** stays a **single small** dedicated model across variants so RAG indexing does not compete with chat VRAM.

## ACE-Step analogy (not a copy)

| ACE-Step 1.5 | Big Brain |
|--------------|-----------|
| Pick **LM** size (0.6B / 1.7B / 4B) for VRAM | Pick **chat variant** (`light` / `balanced` / `quality`) |
| Tier table hides incompatible LMs | Runtime UI **disables** variants below `minVramGb` when VRAM is known; always allow manual override with OOM warning |
| Recommended default per tier | API may suggest `recommendedChatVariantId` from detected VRAM (v1: user picks in Settings) |

Training data / companion identity do **not** change between variants — only the **base weights** loaded in **`llm-chat`**.

## UX rules

1. **Settings → Runtime → Chat model** — radio or cards for the three variants; short VRAM copy on each card.
2. **Not in chat composer** — no per-message model menu (that would feel like multi-agent).
3. **Switching variant** — download missing weights if needed → **restart `llm-chat`** → health check; in-flight chats may error gracefully.
4. **OOM** — surface tier doc link: try `light`, lower `llmNGpuLayers`, or smaller quant.

## Supervisor behavior (target)

```mermaid
flowchart LR
  Manifest[models.json] --> Resolve[Resolve variant → HF id / paths]
  Config[RuntimeConfig.chatModelVariantId] --> Resolve
  Resolve --> LLM[llm-chat load / restart]
```

`RuntimeConfig.chatModelVariantId` is the persisted choice; `chatGgufPath` is **derived** from the manifest (kept in API responses for transparency).

## Stub / dev

vLLM serves manifests `llmModelId` / `--served-model-name` (HF repo ids). Dev default variant: **light**.

## Related

- [`inference-runtime.md`](inference-runtime.md) — embedded lifecycle
- [`design/runtime-settings.md`](../design/runtime-settings.md) — UI panels
- [`docker-wsl-setup.md`](docker-wsl-setup.md) — NVIDIA + compose