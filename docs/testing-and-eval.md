# Testing and eval (planned)

Not implemented in Phase 0. Define early so Phase 2+ does not bolt on quality as an afterthought.

## Unit / integration (Phase 1+)

| Area | Target |
|------|--------|
| API | Vitest + Fastify inject routes |
| `packages/shared` | Zod schema round-trips |
| SSRF | Fetch service blocklist tests |
| Compound attach | `addDatasetIds` never drops existing IDs |

## RAG eval (Phase 2+)

Per dataset: small `golden.jsonl` — question, expected `datasetId` / `sourceId` / keyword.

| Metric | Purpose |
|--------|---------|
| Retrieval hit rate | Right chunk in top-k |
| Answer grounding | No rule ids invented (LLM judge or keyword) |

Borrow patterns from `llm-playground/spikes/rag-lora-expert-track` L6 scaffold when implemented.

## Smoke (compose)

```bash
# Future CI in WSL
docker compose up -d
curl -f http://localhost:4100/api/v1/runtime/status
curl -f http://localhost:4100/api/v1/health
```

## Manual demo script (portfolio)

1. Start stack; runtime green.
2. Grow brain: one MD file → ingest → attach.
3. Ask question; sources panel shows dataset.
4. Grow brain: second dataset → attach; question hits both.

## Non-goals v1

- Full LLM-as-judge CI on every commit
- Load testing Chroma