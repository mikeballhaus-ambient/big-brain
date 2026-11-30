# Companion voice (LoRA behavior tuning)

**UI:** Configure → **Personality** (`/personality`). “Companion voice” is the technical/prompt name; the screen is labeled Personality.

**Facts** stay in Chroma (ingest). **Voice** — warm, conversational, context-aware — is taught with **SFT/LoRA** on chat-style examples that mirror real inference (companion system prompt + optional RAG block).

## What changes in chat after LoRA?

| | Before / after |
|---|----------------|
| Retrieval | Still Chroma; **Sources** still shows hits |
| Tone | Less “reading snippets”; more natural paraphrase |
| Citations | Light mentions when useful—not mandatory `dataset="…"` dumps |
| Unknowns | Still refuses when excerpts do not support an answer |

Runtime prompts already target this voice; see `packages/shared/src/companion-voice.ts` and `buildRagSystemPrompt`.

## Training data

| File | Role |
|------|------|
| `data/training/voice-seed.jsonl` | Curated examples (edit + grow this set) |
| `data/training/exports/*.jsonl` | Optional exports from Personality (need `system` + good replies) |
| `data/training/exports/voice-sft-merged.jsonl` | Built by `npm run train:build-sft` |

Each JSONL line: `{ "messages": [ { "role": "system"|"user"|"assistant", "content": "..." }, ... ] }`.

**System content** should match production: companion prompt + grounding rules + `--- Retrieved knowledge ---` block when teaching RAG answers.

## Curation tips

1. Export chats only where **you** edited assistant replies to sound natural (or hand-write assistants in seed).
2. Include **plain chat** rows (no RAG block) for greetings and follow-ups.
3. Include **“I don’t know”** rows when excerpts are empty or irrelevant.
4. Re-run `npm run train:build-sft` after adding exports.

## Run training

See [`runtime/training/README.md`](../runtime/training/README.md). Requires **GPU in Docker on WSL/Linux** — not in-browser, not native Windows GPU.

Inference is wired via **Grow → Train** (status + mode) and **Runtime** (restart LLM). **Datasets unchanged.**

## End-to-end test checklist

1. **Prompt (no GPU)** — Grow → Train → **Sync companion prompt**; chat should already sound more natural via RAG rules.
2. **Build JSONL** — **Build SFT JSONL** or `npm run train:build-sft`.
3. **Train LoRA (GPU)** — `npm run train:run` → `data/models/lora-companion-voice/`.
4. **Merge** — `npm run train:merge` or UI **Merge adapter** → `data/models/companion-voice-merged/`.
5. **Enable** — LLM voice mode **Merged**; **Stop** then **Start** LLM in Runtime.
6. **Smoke** — RAG question + casual hello; Sources still populated on factual asks.

API: `GET /api/v1/training/status`, `PATCH /api/v1/training/voice-config`, `POST .../build-sft`, `.../merge`, `.../sync-companion-prompt`.

## Smoke test

1. Same factual questions as RAG QA — **Sources** populated, answer paraphrases chunks.
2. “Say hello” — friendly, short, no fake citations.
3. Off-corpus question — honest “not in attached knowledge.”

Related: [`training-and-fine-tune.md`](training-and-fine-tune.md), [`design/training-pillar-ui.md`](../design/training-pillar-ui.md).