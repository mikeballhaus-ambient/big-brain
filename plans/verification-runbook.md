# Verification runbook (MVP)

Use this after `npm run dev` or a fresh clone.

## 1. Infra

```bash
curl -s http://localhost:5174/api/v1/health
curl -s http://localhost:5174/api/v1/runtime/status | jq .
```

Settings → **Runtime** → **Verify manifest** → **Start LLM** (first start may download weights).

## 2. Grow brain

**Fast path (mock knowledge):**

```bash
npm run fixtures:http    # second terminal — URL HTML fixture
# seed:samples runs automatically on first dev when data/ has no datasets
npm run seed:samples       # manual re-seed (Big Brain guide + books + Storyteller)
npm run seed:fixtures      # legacy knowledge pack only
```

Manual path:

1. `/grow/acquire` — dataset **Knowledge fixtures (mock)** or create new; files from [`fixtures/knowledge/`](../fixtures/knowledge/README.md); URL `http://127.0.0.1:9080/big-brain-fixture-article.html` (`fixtures:http`); API `http://127.0.0.1:9081/v1/crops` (`fixtures:api`); RSS `http://127.0.0.1:9082/ag-updates.rss.xml` (`fixtures:feed`).
2. `/grow/ingest` — **Suggest with model**, **Preview chunks**, **Approve & ingest**.
3. Confirm dataset detail shows job **done** and `chunkCount > 0`.
4. Upload `fixtures/knowledge/organic-farming-notes.pdf` → extract **ready** → ingest → chat asks about cover crops.
5. Upload `fixtures/knowledge/organic-farming-notes.docx` (or your own `.docx`) → extract **ready** → ingest → chat cites Word content (e.g. marker `FIXTURE-DOCX-9k2m`).
6. **RSS / Atom** — `fixtures:feed`, preview → add feed → ingest → chat cites entry text (marker `FIXTURE-FEED-7m3k`); remove source from **Sources on this dataset** (including after ingest).
7. Optional negative: upload `fixtures/knowledge/future-types/sample.pdf` → **422** no extractable text.

## 3. Agent + chat

1. `/agent` — brain summary lists dataset; optional prompt edit.
2. `/chat` — question grounded in ingested text; open **Sources**.
3. Manual scenarios (todos, delegation, RAG, ECAN UI): [`../docs/manual-walkthrough-scenarios.md`](../docs/manual-walkthrough-scenarios.md).

## 4. Automated checks

```bash
npm run test:ssrf
npm run test:feed-snapshot   # npm run fixtures:feed first
npm run eval:rag   # needs attached datasets + indexed chunks
npm run eval:ecan  # P4 / catalog / compile (no LLM)
npm run eval:ncp   # NCP arms A/B/C unit; add --live + BB_NCP_BENCHMARK_MODE=1 for chat battery
```

## 5. Prod-like (optional)

```bash
npm run docker:up
curl -s http://localhost:4100/api/v1/runtime/status
```