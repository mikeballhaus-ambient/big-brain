# Companion voice LoRA (behavior SFT)

**Goal:** friendlier, conversational replies **with** RAG—not replacing Chroma.

| Layer | Teaches |
|-------|---------|
| RAG + prompt | Facts from attached datasets |
| LoRA (this) | Tone, flow, habits (no robotic citations) |

## Quick path

```bash
# 1. Build training file (seed + any files in data/training/exports/*.jsonl)
npm run train:build-sft

# 2. Train (Linux/WSL + NVIDIA GPU — not native Windows)
docker compose -f runtime/compose/compose.yml \
  -f runtime/compose/compose.dev.yml \
  -f runtime/compose/compose.train.yml \
  --profile train run --rm train
```

Artifacts: `data/models/lora-companion-voice/`. Import adapter per engine (vLLM LoRA mount TBD in Runtime UI).

## Environment

| Var | Default |
|-----|---------|
| `TRAIN_BASE_MODEL` | `Qwen/Qwen3-4B-Instruct-2507` |
| `TRAIN_JSONL` | `/data/training/exports/voice-sft-merged.jsonl` |
| `OUTPUT_DIR` | `/data/models/lora-companion-voice` |
| `HF_HOME` | `/data/cache/huggingface` (on the mounted `data/` volume — reused across train/merge runs) |

**Model cache:** `npm run train:build-image` can prefetch the default base model into the image (`PREFETCH_BASE_MODEL=1`, the default). Each one-off `compose run` still loads weights onto the GPU, but after the first run downloads should hit `data/cache/huggingface` instead of Hugging Face. Use a different base with `TRAIN_BASE_MODEL=...` at build and run time; set `PREFETCH_BASE_MODEL=0` to skip the large image layer.

See [`docs/companion-voice-lora.md`](../../docs/companion-voice-lora.md).