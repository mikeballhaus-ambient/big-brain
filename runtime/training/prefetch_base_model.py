#!/usr/bin/env python3
"""Bake default TRAIN_BASE_MODEL into the image (docker build)."""
from __future__ import annotations

import os
import sys

from huggingface_hub import snapshot_download


def main() -> int:
    model = os.environ.get("TRAIN_BASE_MODEL", "Qwen/Qwen3-4B-Instruct-2507")
    cache = os.environ.get("HF_HOME", "/train/hf-baked")
    os.makedirs(os.path.join(cache, "hub"), exist_ok=True)
    print(f"Prefetching {model} into {cache} …", flush=True)
    snapshot_download(repo_id=model)
    print("Prefetch done.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())