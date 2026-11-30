#!/usr/bin/env python3
"""Merge companion voice LoRA into a full HF snapshot for vLLM."""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path


def main() -> int:
    base_model = os.environ.get("TRAIN_BASE_MODEL", "Qwen/Qwen3-4B-Instruct-2507")
    adapter_dir = Path(
        os.environ.get("LORA_ADAPTER_DIR", "/data/models/lora-companion-voice"),
    )
    output_dir = Path(
        os.environ.get("MERGED_OUTPUT_DIR", "/data/models/companion-voice-merged"),
    )

    if not adapter_dir.is_dir():
        print(f"Missing adapter: {adapter_dir}", file=sys.stderr)
        print("Train first: docker compose ... --profile train run --rm train", file=sys.stderr)
        return 1

    try:
        import torch
        from peft import PeftModel
        from transformers import AutoModelForCausalLM, AutoTokenizer
    except ImportError as exc:
        print("Install peft/transformers in train image:", exc, file=sys.stderr)
        return 1

    print(f"Base: {base_model}")
    print(f"Adapter: {adapter_dir}")
    print(f"Output: {output_dir}")
    print("BIG_BRAIN_PHASE message=Loading base model for merge…", flush=True)

    tokenizer = AutoTokenizer.from_pretrained(adapter_dir, trust_remote_code=True)
    base = AutoModelForCausalLM.from_pretrained(
        base_model,
        torch_dtype=torch.bfloat16,
        device_map="cpu",
        trust_remote_code=True,
    )
    peft = PeftModel.from_pretrained(base, str(adapter_dir), is_trainable=False)
    print("BIG_BRAIN_PHASE message=Merging LoRA weights…", flush=True)
    merged = peft.merge_and_unload()

    if output_dir.exists():
        shutil.rmtree(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    print("BIG_BRAIN_PHASE message=Writing merged model to disk…", flush=True)
    merged.save_pretrained(str(output_dir), safe_serialization=True)
    tokenizer.save_pretrained(str(output_dir))
    print("Merged model saved to", output_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())