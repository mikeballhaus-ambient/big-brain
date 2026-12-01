# Testing and eval

Mock knowledge lives in [`fixtures/knowledge/`](../fixtures/knowledge/README.md). Seed with `npm run seed:fixtures` (API + Chroma up; `npm run fixtures:http` for URL source).

## Unit / integration (Phase 1+)

| Area | Target |
|------|--------|
| API | Vitest + Fastify inject routes |
| `packages/shared` | Zod schema round-trips |
| SSRF | `npm run test:ssrf` — `scripts/test-ssrf.mjs` |
| Compound attach | `addDatasetIds` never drops existing IDs |

## NCP parity (ECAN §7)

See [`ncp-benchmark.md`](ncp-benchmark.md) and **[`local-ecan-testing.md`](local-ecan-testing.md)** (Compose env + **ECAN lab** UI). **`npm run eval:ncp`** (unit); **`npm run eval:ncp -- --live`** with benchmark mode on. Arms **A / B / C / ECAN** via `ncpBenchArm` or lab defaults.

## RAG eval (Phase 2+)

`npm run eval:rag` — reads `scripts/eval/golden-questions.json`, runs retrieval against companion `datasetIds` (no LLM judge).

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
2. `npm run fixtures:http` + `npm run seed:fixtures` (or manual uploads from `fixtures/knowledge/`).
3. Ask question; sources panel shows dataset.
4. `npm run eval:rag` — all golden rows should pass.

## Non-goals v1

- Full LLM-as-judge CI on every commit
- Load testing Chroma