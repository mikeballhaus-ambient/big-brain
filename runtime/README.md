# Runtime assets

| Path | Purpose |
|------|---------|
| `manifest/models.json` | HF model ids, VRAM tiers, embed target |
| `compose/compose.yml` | **Chroma + `llm-chat` + `llm-embed` + api + web** |
| `compose/compose.dev.yml` | Publish Chroma/LLM ports for `npm run dev` |
| `data/hf-cache/` | Hugging Face weights (bind-mount for vLLM) |

Design: [`docs/inference-runtime.md`](../docs/inference-runtime.md).