#!/usr/bin/env python3
"""LoRA SFT for Big Brain companion voice (behavior, not facts)."""
from __future__ import annotations

import os
import sys
from pathlib import Path


def main() -> int:
    jsonl = Path(os.environ.get("TRAIN_JSONL", "/data/training/exports/voice-sft-merged.jsonl"))
    base_model = os.environ.get("TRAIN_BASE_MODEL", "Qwen/Qwen3-4B-Instruct-2507")
    output_dir = Path(os.environ.get("OUTPUT_DIR", "/data/models/lora-companion-voice"))
    max_steps = int(os.environ.get("TRAIN_MAX_STEPS", "60"))
    lora_r = int(os.environ.get("LORA_R", "16"))

    if not jsonl.is_file():
        print(f"Missing training file: {jsonl}", file=sys.stderr)
        print("Run from repo root: npm run train:build-sft", file=sys.stderr)
        return 1

    try:
        import torch
        from datasets import load_dataset
        from peft import LoraConfig
        from transformers import AutoModelForCausalLM, AutoTokenizer, TrainerCallback, TrainingArguments
        from trl import SFTTrainer
    except ImportError as exc:
        print("Install training deps in the train image:", exc, file=sys.stderr)
        return 1

    if not torch.cuda.is_available():
        print("CUDA not available — LoRA SFT expects a GPU in the train container.", file=sys.stderr)
        return 1

    print(f"Base model: {base_model}")
    print(f"JSONL: {jsonl}")
    print(f"Output: {output_dir}")
    print("BIG_BRAIN_PHASE message=Loading training examples…", flush=True)

    ds = load_dataset("json", data_files=str(jsonl), split="train")

    def to_text(example: dict) -> dict:
        msgs = example["messages"]
        lines = []
        for m in msgs:
            role = m["role"].upper()
            lines.append(f"<|{role}|>\n{m['content']}")
        lines.append("<|END|>")
        return {"text": "\n".join(lines)}

    ds = ds.map(to_text)

    print("BIG_BRAIN_PHASE message=Loading tokenizer and base model on GPU…", flush=True)
    tokenizer = AutoTokenizer.from_pretrained(base_model, trust_remote_code=True)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model = AutoModelForCausalLM.from_pretrained(
        base_model,
        torch_dtype=torch.bfloat16,
        device_map="auto",
        trust_remote_code=True,
    )

    peft_config = LoraConfig(
        r=lora_r,
        lora_alpha=lora_r * 2,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )

    output_dir.mkdir(parents=True, exist_ok=True)

    class BigBrainProgressCallback(TrainerCallback):
        def __init__(self, total_steps: int) -> None:
            self.total_steps = total_steps

        def on_log(self, args, state, control, logs=None, **kwargs):
            step = state.global_step
            if step is not None and self.total_steps > 0:
                print(
                    f"BIG_BRAIN_PROGRESS step={step} total={self.total_steps}",
                    flush=True,
                )

    args = TrainingArguments(
        output_dir=str(output_dir),
        per_device_train_batch_size=1,
        gradient_accumulation_steps=4,
        max_steps=max_steps,
        learning_rate=2e-4,
        logging_steps=1,
        save_steps=max_steps,
        bf16=True,
        report_to="none",
    )

    trainer = SFTTrainer(
        model=model,
        train_dataset=ds,
        processing_class=tokenizer,
        args=args,
        peft_config=peft_config,
        callbacks=[BigBrainProgressCallback(max_steps)],
    )
    print(
        f"BIG_BRAIN_PROGRESS step=0 total={max_steps}",
        flush=True,
    )
    trainer.train()
    print(
        f"BIG_BRAIN_PROGRESS step={max_steps} total={max_steps}",
        flush=True,
    )
    print("BIG_BRAIN_PHASE message=Saving trained adapter…", flush=True)
    trainer.save_model(str(output_dir))
    tokenizer.save_pretrained(str(output_dir))
    print("Done. Adapter saved to", output_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())