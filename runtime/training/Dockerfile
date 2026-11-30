# RTX 50-series (sm_120 / Blackwell) needs PyTorch 2.7+ built with CUDA 12.8 — not 2.4 + cu124.
FROM pytorch/pytorch:2.7.1-cuda12.8-cudnn9-runtime

WORKDIR /train
# Pinned set — unpinned `trl`/`transformers` often break imports (e.g. BloomPreTrainedModel lazy load).
# Qwen3 base (TRAIN_BASE_MODEL) needs transformers>=4.51.0
RUN pip install --no-cache-dir \
    "transformers==4.51.3" \
    "datasets==3.1.0" \
    "peft==0.13.2" \
    "trl==0.15.2" \
    "accelerate==0.34.2" \
    "rich>=13.7.0" \
    "sentencepiece>=0.2.0" \
    "protobuf>=4.25.0"

ARG TRAIN_BASE_MODEL=Qwen/Qwen3-4B-Instruct-2507
ARG PREFETCH_BASE_MODEL=1

ENV TRAIN_BASE_MODEL=${TRAIN_BASE_MODEL}
ENV HF_HOME=/train/hf-baked
ENV HUGGINGFACE_HUB_CACHE=/train/hf-baked/hub

COPY train_voice_lora.py merge_voice_lora.py prefetch_base_model.py entrypoint.sh /train/
RUN chmod +x /train/entrypoint.sh

# Optional: download tokenizer + weights at image build (skip with --build-arg PREFETCH_BASE_MODEL=0).
RUN if [ "$PREFETCH_BASE_MODEL" = "1" ]; then python /train/prefetch_base_model.py; fi

ENTRYPOINT ["/train/entrypoint.sh"]
CMD ["python", "/train/train_voice_lora.py"]