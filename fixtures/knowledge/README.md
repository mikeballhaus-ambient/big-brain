# Mock knowledge fixtures

Curated sources for **Acquire → Ingest → RAG** manual QA, **`npm run seed:samples`** (Big Brain guide pack), and legacy `npm run seed:fixtures`.

## Big Brain guide (`guide/`)

Eleven `guide/` chapters plus overview, **`README.md`**, **`ingest-pipeline.md`**, companion/troubleshooting/checklist in the **Big Brain guide** pack — `fixtures/sample-packs/big-brain-guide/catalog.json` (**17** file sources). Eval markers: `FIXTURE-GUIDE-*`, `FIXTURE-GUIDE-PDF-STEPS`, `FIXTURE-TROUBLESHOOT-3n7q`.

## Supported in v1

| Kind | Fixtures | Use |
|------|----------|-----|
| Markdown | `big-brain-overview.md`, `ingest-pipeline.md`, … | Files |
| Plain text | `short-lines-checklist.txt`, … | Files |
| PDF | `organic-farming-notes.pdf` | Text extract |
| Word | `organic-farming-notes.docx` | `node scripts/generate-docx-fixture.mjs` |
| URL (HTML) | [`http/url-parse-expectations.md`](http/url-parse-expectations.md) | `npm run fixtures:http` |
| REST API (JSON) | [`api/crops.json`](api/crops.json) | `npm run fixtures:api` |
| RSS / Atom | [`feed/`](feed/) | `npm run fixtures:feed` |

### Feed testing

| Command | Endpoint |
|---------|----------|
| `npm run fixtures:feed` | `http://127.0.0.1:9082/ag-updates.rss.xml` |

Marker: `FIXTURE-FEED-7m3k`. Atom: `/ag-updates.atom.xml`.

### REST API testing

| Command | Endpoint |
|---------|----------|
| `npm run fixtures:api` | `http://127.0.0.1:9081/v1/crops` |

Marker in payload: `FIXTURE-API-8k2m`. Paginate with `?page=1&limit=2`.

**Auth (default):** header `Authorization: Bearer bb-fixture-dev-token`  
Disable on server: `FIXTURE_API_TOKEN=off npm run fixtures:api`

```bash
curl -s -H "Authorization: Bearer bb-fixture-dev-token" http://127.0.0.1:9081/v1/crops | head
```

### URL testing

| Command | Endpoint |
|---------|----------|
| `npm run fixtures:http` | `http://127.0.0.1:9080/big-brain-fixture-article.html` |

## SQLite

Per-database upload → list tables → build ingest text. **No join inference.**

## One-shot seed

```bash
npm run fixtures:http    # optional URL
npm run fixtures:api     # optional API (separate terminal)
npm run seed:fixtures
npm run eval:rag
```