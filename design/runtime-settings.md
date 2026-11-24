# Runtime settings (UI)

Replaces the old “Provider / LM Studio URL” screen.

## Route

`/settings/runtime` (alias `/settings/provider` may redirect here during transition)

## Panels

### Status

| Field | Display |
|-------|---------|
| Overall | Running / Starting / Degraded / Stopped |
| API | green/red |
| Chroma | green/red + collection count (optional) |
| LLM | green/red + loaded model names |

Actions: **Restart runtime**, **Stop** (dev only)

### Models

| Control | Purpose |
|---------|---------|
| Chat GGUF path | Read-only path + “Open folder” |
| Embed GGUF path | Read-only path |
| Download / verify | Check manifest checksums; fetch if missing |
| GPU layers | Slider; link to VRAM tier doc |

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