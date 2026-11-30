# Ingest — chunking, jobs, and re-indexing

**Guide markers:** `FIXTURE-GUIDE-INGEST`, `FIXTURE-INGEST-02`

## Why ingest is separate from acquire

**Ingestion copilot** philosophy: the model may **suggest** parse/chunk settings and you **preview** results, but vectors are written only after **Approve & ingest**. That prevents bad chunk boundaries from polluting your brain silently.

## Pipeline stages

```text
Extract (acquire) → Suggest parse profile → Preview chunks → Approve & ingest → Chroma upsert
```

1. **Extract** — deterministic read of file (including PDF/Word text) or fetched content (already done in acquire).
2. **Suggest** — LLM or heuristics propose `chunking`: strategy (e.g. paragraph), `maxChars`, `overlapChars`.
3. **Preview** — show sample chunks; **no embedding**.
4. **Commit** — batch embed via embedded `/v1/embeddings`; upsert into collection named for this **dataset id**.
5. **Job record** — SQLite `ingest_jobs` track status, errors, chunk counts.

## Chunking strategies (conceptual)

| Strategy | When it helps |
|----------|----------------|
| **Paragraph** | Prose docs, markdown with blank lines |
| **Fixed size** | Dense text, logs, checklists (`short-lines-checklist.txt` tests this) |
| **Structural** | Future: headings, page markers from PDF |

**Overlap** helps queries that span chunk boundaries — typical 100–200 characters on ~1200 char chunks.

## Bulk approve (many sources)

On **Grow → Ingest**, when several sources are pending review:

- **Approve all with defaults** — preview each with default chunking (paragraph, 1200 chars, 150 overlap) and mark approved (no model suggest).
- **Approve all & ingest** — same, then one batch embed after confirmation.
- **Already indexed** — same bulk pair for **re-ingest**: **Approve all with defaults** / **Approve all & re-ingest** (re-embed and replace vectors per source; use after embed model or extract text changes).

Still **user-initiated** — not automatic on upload. Inspect any source individually if defaults look wrong.

## Re-ingest

- **UI:** **Datasets →** open the dataset → **Re-ingest** on an indexed source, or **Grow → Ingest** → **Already indexed** → pick source → preview → **Re-ingest now**.
- Changing chunk settings and re-ingesting **the same source** replaces chunks tagged with that `sourceId` only.
- Other sources in the dataset and other datasets are unchanged.
- Old vectors from a prior profile may not match if you partially failed mid-job — prefer viewing job status and retry.

## Ingest jobs UI

- States include running, done, failed.
- Failures: embedding timeout, Chroma unreachable, empty extract, etc.
- API on boot may **repair** ingest job rows against Chroma counts after migrations — if UI shows “needs review” but vectors exist, see troubleshooting (`FIXTURE-TROUBLESHOOT-3n7q`).

## Attach after ingest

Ingest can prompt to **attach dataset to agent**. Attachment is **additive**: `datasetIds` grows; nothing is detached automatically.

## Embedding and collections

- One Chroma **collection per dataset** (keyed by dataset id).
- Chunk metadata includes `datasetId`, `sourceId`, `sourceKind`, `sourceLabel`, optional title/section.
- Deleting a dataset should delete the collection by **name** (not stale UUID) to avoid orphan vectors.

## Parse assist and the LLM

Suggest step calls the **same embedded LLM** as chat. If Runtime is down, suggest may fail — start LLM first.

Do not send secrets in sample text to the model for suggest unless you intend to; debug logging of prompts should stay off in production.

## Golden eval hooks

Test keywords used in eval fixtures: **ingest**, **Chroma**, **dataset**, **Brain**, **preview**, **commit**. The checklist fixture `FIXTURE-TXT-04` lists ten regression lines for automation.