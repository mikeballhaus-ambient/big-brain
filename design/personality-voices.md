# Personality — voice adapters

**Nav:** **Personality** always appears under Configure (muted when `personality.available` is false). The page is always usable; `unavailableMessage` only applies to **Train** / **Install**. Describe, improve, and generate dataset need the chat LLM only. Chat-style sync stays on **Agent**.

**GPU detection:** Host `nvidia-smi` first; if missing (typical in dev container), probe `docker run --gpus all` with the CUDA base image — training uses Docker anyway.

Users **create named voices** in the UI. Each voice is a LoRA adapter (+ optional merged weights) stored under `data/models/voices/{id}/`.

## User flow

Per-voice setup uses **PrimeVue tabs** (Describe → Prepare → Train → Install → Use in chat). Tabs with satisfied criteria show a green completion background; opening a voice selects the first incomplete tab.

1. **Create new voice** — name only (`POST /api/v1/voices`)
2. **Describe + dataset** — textarea + model **improve-description**; **generate-dataset** writes JSONL under per-voice `exports/` (replaces saved chat exports in UI)
3. **Prepare** — bundle seed + voice exports (`VOICE_ID` build-sft)
4. **Train** — API runs Docker train profile with per-voice paths
5. **Install** — merge adapter for vLLM
6. **Use in chat** — sets active voice + `voice-config` paths; **copies `systemPromptSnapshot` from Prepare** onto the agent profile (saving prior instructions in `voice-config.companionBaseSystemPrompt`); **Use default** restores that base prompt. UI **stops/starts the embedded LLM** (best effort) and opens **Agent** with that personality selected. On **Agent**, changing the dropdown only previews instructions until **Save** (then voice APIs + LLM restart).

**Chat style** (sync prompt) is separate — instant, no new adapter.

## API

| Method | Path |
|--------|------|
| GET | `/api/v1/voices` |
| POST | `/api/v1/voices` |
| PATCH | `/api/v1/voices/:id` | `{ description?, name? }` |
| POST | `/api/v1/voices/:id/improve-description` | `{ description }` → tightened text |
| POST | `/api/v1/voices/:id/generate-dataset` | `{ description }` → LLM JSONL in `exports/` |
| GET | `/api/v1/voices/:id/examples` | Merged export JSONL + prepared bundle line count |
| PUT | `/api/v1/voices/:id/examples` | Replace all export JSONL for this voice |
| POST | `/api/v1/voices/:id/examples` | Append manual JSONL file |
| POST | `/api/v1/voices/:id/prepare` |
| POST | `/api/v1/voices/:id/train` | Optional `Accept: text/event-stream` — SSE log lines from Docker training |
| POST | `/api/v1/voices/:id/install` | Same SSE pattern for merge/install |
| POST | `/api/v1/voices/:id/cancel-job` | `{ job: "train" \| "install" }` — stop compose worker + running container |
| POST | `/api/v1/voices/:id/use` |
| POST | `/api/v1/voices/use-default` |

Legacy `/api/v1/training/*` remains for status + prompt sync until fully migrated.

## Runtime

**Runtime default:** `voice-config.mode` **`adapter`** — llm compose loads **AWQ base + per-voice LoRA** (`compose.voice-lora.yml`, OpenAI `model: voice`). **`merged`** (full bf16 snapshot) remains available for debugging / high-VRAM hosts via `compose.voice-llm.yml` (`BB_VOICE_MERGED_REL`).