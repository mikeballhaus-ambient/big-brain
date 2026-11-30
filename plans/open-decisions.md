# Open decisions

**Status:** Defaults **locked for Phase 1** unless the user overrides in chat.

| # | Decision | Locked default |
|---|----------|----------------|
| 1 | Display name | **Big Brain**; default agent name **Agent** |
| 2 | API framework | **Fastify** |
| 3 | Vector DB v1 | **Chroma** (compose service) |
| 4 | Job queue | **In-process** in API container (MVP) |
| 5 | URL scope v1 | **Single URL** only |
| 6 | File types | **MD + TXT** shipped; **PDF** = **H1** backlog; DOCX later |
| 7 | Git | **Own repo**; parent ignores `big-brain/` |
| 8 | THE-LAB | **Independent**; promote libs later |
| 9 | LLM | **Embedded** `llm` container — OpenAI `/v1` on the compose network; **inference engine not locked** (GGUF/llama.cpp was a spike assumption, not a user requirement) |
| 10 | Deployment | **Docker Compose on WSL2** |
| 11 | Fine-tune in app | **No** native Windows — `compose --profile train` |
| 12 | UI framework | **Vue 3 + PrimeVue + Tailwind** |
| 13 | Config UX | **Grow brain** stepped pillars (see configuration-journey) |
| 14 | Chat identity | **One agent** in the UI — no persona picker; knowledge grows via RAG (`datasetIds` on singleton profile) |
| 15 | Chat base model | **Three variants** (`light` / `balanced` / `quality`) in Runtime — ACE-Step-style VRAM tiers; same agent; manifest [`runtime/manifest/models.json`](../runtime/manifest/models.json); see [`docs/gpu-model-tiers.md`](../docs/gpu-model-tiers.md) |
| 16 | Inference engine | **vLLM** — **`llm-chat`** + **`llm-embed`** (shipped); OpenAI `/v1`; GGUF/llama.cpp optional alternate |
| 17 | Chat modality v1 | **Text only** — no vision attachments, no image generation; RAG + ingest are the brain |
| 18 | Chat model family | **Qwen3 Instruct (non-thinking)** — three HF tiers in manifest; conversational, not Coder; see [`docs/model-stack.md`](../docs/model-stack.md) |
| 19 | GPU / llm lifecycle | User can **start/stop** `llm` from Runtime (and API) to **free VRAM** for `train` profile; full container stop default on single GPU |
| 20 | Operations UX | **All** runtime/train/ingest orchestration from **UI**; **API** runs compose/Docker; progress via **WebSocket** (`/api/v1/ws`); chat stays **SSE** — [`design/runtime-orchestration.md`](../design/runtime-orchestration.md) |

## Still optional (user choice, not blocking)

| Item | Notes |
|------|-------|
| Git remote host | GitHub / Azure / Cursor Origin — user adds |
| HF quant (AWQ/FP8) per tier | Tune in manifest after first vLLM smoke on target GPU |
| Product marketing name | May differ from repo folder name |

## Notes

- LM Studio / cloud LLM: expert `LLM_URL` override only — not guided UX.
- Parent **LLM_Workspace** spikes (LM Studio, GGUF export) are **not** product defaults unless re-litigated here.