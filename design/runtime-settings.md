# Runtime settings (UI)

Replaces the old “Provider / LM Studio URL” screen.

## Route

`/configure/runtime` (legacy `/settings/runtime` and `/settings/provider` redirect here)

## Panels

### Status

| Field | Display |
|-------|---------|
| Overall | Running / Starting / Degraded / Stopped |
| API | green/red |
| Chroma | green/red + collection count (optional) |
| LLM | green/red + loaded model names |

Actions: **Start** / **Stop** / **Restart** `llm` (frees GPU when stopped — training is also started from UI). Progress via **WebSocket** ([`runtime-orchestration.md`](runtime-orchestration.md)), not polling.

### Models

| Control | Purpose |
|---------|---------|
| **Chat variant** | Cards or radio: **Light / Balanced / Quality** — VRAM hint per variant; maps to manifest ([`../docs/gpu-model-tiers.md`](../docs/gpu-model-tiers.md)) |
| Active GGUF path | Read-only resolved path + “Open folder” |
| Embed GGUF path | Read-only path (single embed for all variants) |
| Download / verify | Fetch missing variant GGUFs; checksum manifest |
| GPU layers | Slider; link to GPU tier doc |
| Apply variant | Restart `llm` after change; disable Apply while switching |

### Advanced (collapsed)

- Internal ports (read-only)
- Log tail link or last 50 lines
- Expert: override LLM URL (discouraged)

## First-run

Wizard step after install: “Download companion models” → progress → “Start runtime” → health check → land on Chat.

## Errors

| Error | Copy |
|-------|------|
| Missing GGUF | “Download models to continue” |
| Port in use | “Another Big Brain or service is using port …” |
| OOM on load | “Try fewer GPU layers or use the recommended embed model” |