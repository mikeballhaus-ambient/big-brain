#!/usr/bin/env sh
# Seed host HF cache from image-baked weights on first run; then use data volume only.
set -eu

HF_HOME="${HF_HOME:-/data/cache/huggingface}"
export HF_HOME
export TRANSFORMERS_CACHE="${TRANSFORMERS_CACHE:-$HF_HOME}"
export HUGGINGFACE_HUB_CACHE="${HUGGINGFACE_HUB_CACHE:-$HF_HOME/hub}"

mkdir -p "$HUGGINGFACE_HUB_CACHE"

BAKED="/train/hf-baked"
STAMP="$HUGGINGFACE_HUB_CACHE/.big-brain-baked-seeded"

if [ -d "$BAKED/hub" ] && [ ! -f "$STAMP" ]; then
  echo "BIG_BRAIN_PHASE message=Seeding Hugging Face cache from training image…"
  if cp -a "$BAKED/hub/." "$HUGGINGFACE_HUB_CACHE/" 2>/dev/null; then
    : >"$STAMP"
  else
    echo "BIG_BRAIN_PHASE message=Could not seed cache (continuing with existing cache)…" >&2
  fi
fi

exec "$@"