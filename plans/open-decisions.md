# Open decisions

**Status:** Defaults **locked for Phase 1** unless the user overrides in chat.

| # | Decision | Locked default |
|---|----------|----------------|
| 1 | Display name | **Big Brain**; default agent name **Companion** |
| 2 | API framework | **Fastify** |
| 3 | Vector DB v1 | **Chroma** (compose service) |
| 4 | Job queue | **In-process** in API container (MVP) |
| 5 | URL scope v1 | **Single URL** only |
| 6 | First file types | **MD + TXT** in Epic B; **PDF** in Epic D |
| 7 | Git | **Own repo**; parent ignores `big-brain/` |
| 8 | THE-LAB | **Independent**; promote libs later |
| 9 | LLM | **Embedded** `llm` container (llama-server) |
| 10 | Deployment | **Docker Compose on WSL2** |
| 11 | Fine-tune in app | **No** native Windows — `compose --profile train` |
| 12 | UI framework | **Vue 3 + PrimeVue + Tailwind** |
| 13 | Config UX | **Grow brain** stepped pillars (see configuration-journey) |

## Still optional (user choice, not blocking)

| Item | Notes |
|------|-------|
| Git remote host | GitHub / Azure / Cursor Origin — user adds |
| Exact default GGUF models | Pin in `runtime/manifest/models.json` during Phase 1 |
| Product marketing name | May differ from repo folder name |

## Notes

- LM Studio / cloud LLM: expert `LLM_URL` override only — not guided UX.
- Reference spike: `llm-playground/spikes/rag-lora-expert-track/` (patterns; spike was LM Studio–centric).