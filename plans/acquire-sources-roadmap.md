# Acquire sources — product spec

**Backlog:** [`mvp-backlog.md`](mvp-backlog.md) (H0–H5 **done**) · **Summary:** [`../docs/roadmap.md`](../docs/roadmap.md)

**Note:** This spec remains the reference for Acquire behavior. **H1 PDF** and **H2 API** (and H3–H5) are **shipped** — not active implementation targets.

**Baseline (shipped):** all source kinds in [`../design/acquire-sources.md`](../design/acquire-sources.md).

---

## Principles

1. **Acquire → Ingest** unchanged: extract artifact first, then parse assist, preview, **Approve & ingest**.
2. **Additive compound brain** — refresh/re-ingest replaces vectors only for affected sources when that feature ships.
3. **Safety:** SSRF for URL/API; size caps on uploads and extracts.

---

## Track 1 — PDF (H1)

### User model

| Concept | Meaning |
|---------|---------|
| **PDF source** | One uploaded `.pdf` → one `Source` row (`kind: file`, `mime: application/pdf`) or dedicated `kind: pdf` if shared schema prefers discrimination — **lock in H1 implementation** in `data-model.md`. |
| **Extract** | Deterministic text from PDF bytes → `data/blobs/sources/{id}/extract.txt` (+ optional `source.pdf` raw). |

### Flow

```text
Add PDF → API extract (sync or short job) → extract preview / stats → Continue to Ingest
  → suggest parse → preview chunks → approve → embed → RAG
```

### Extract behavior (v1)

| Rule | Detail |
|------|--------|
| Library | **pdf-parse** primary candidate; no OCR in v1 |
| Failure | Empty extract, password-protected, or corrupt → `extractStatus: failed`, `extract_error` message |
| Markers | Optional `--- Page N ---` or similar between pages for chunk metadata |
| Limits | Reuse upload size cap; reject over `URL_FETCH_MAX_BYTES`-scale limit per product env |

### Ingest / RAG metadata

Chunk metadata: `sourceKind: file`, `mime: application/pdf`, optional `pageNumber` / `pageRange`, `sourceLabel`.

### H1 exit criteria

- Upload text-based fixture PDF; extract ready; ingest; chat retrieves content with source citation showing PDF name (and page when markers enabled).
- Upload `fixtures/knowledge/future-types/sample.pdf` or dedicated fixture — behavior documented (pass or expected fail).
- No regression on `.txt` / `.md` / URL acquire.

### Fixtures

- Promote a small **text PDF** into `fixtures/knowledge/` for seed/eval (keep scanned PDF in `future-types/` for negative test).

---

## Track 2 — REST API snapshot (H2)

| Step | Behavior |
|------|----------|
| Configure | URL, method (GET default), auth header ref, page/limit caps |
| Fetch | SSRF rules [`../docs/security.md`](../docs/security.md); store raw JSON |
| Extract | Normalize to JSONL or markdown text artifact |
| Ingest | Existing wizard |

One **source row** per endpoint configuration (not multi-endpoint pack in v1).

### H2 exit criteria

- One REST URL ingested; SSRF tests pass; chat retrieves chunks.

---

## Parked — SQLite multi-file joins (was H1)

**Status:** Upload, schema introspection, table selection, and **per-table markdown dumps** are implemented. **Not scheduled in H1:**

- Join inference across files (`infer-joins`, `join-profile`)
- User confirm join UI
- Cross-file join views in extract
- Refresh + scoped re-ingest for SQLite set
- RAG citations `dbFile` / `joinId`

API stubs returning **501** remain until this track is explicitly reopened.

### Reference (unchanged spec)

**User model:** Each `.sqlite` / `.db` is its own source; dataset holds many; join profile is dataset-scoped.

**Join inference signals:** FK metadata, column name/type overlap, sample value overlap.

See git history and [`../design/acquire-sources.md`](../design/acquire-sources.md) for SQLite detail.

---

## Backlog mapping (all shipped)

| ID | Deliverable |
|----|-------------|
| H0 | Zod types, join profile schema, API contracts, sqlite upload baseline |
| H1 | PDF upload, extract, UI, metadata, fixtures |
| H2 | API source + fetch + extract + ingest |
| H3 | Word extract |
| H4 | Feed snapshot |
| H5 | GitHub archive snapshot |

---

## Data model

| `kind` | Notes |
|--------|--------|
| `file` | Extend MIME allowlist with `application/pdf`; raw + extract paths |
| `url` | Unchanged |
| `sqlite` | Baseline shipped; join profile **parked** |
| `api` | Shipped (H2) |

See [`../docs/data-model.md`](../docs/data-model.md) for current shapes.

---

## Acquire UX (pillar 1)

**PDF (H1):** File upload accepts `.pdf`; show page count / char count after extract; link to Ingest when `extractStatus: ready`.

**SQLite (baseline):** Existing upload + table dump flow — no join step until parked track reopens.

**API (H2):** File \| URL \| Database \| **API endpoint**.

---

## Related

- [`configuration-journey.md`](../design/configuration-journey.md)
- [`acquire-sources.md`](../design/acquire-sources.md)
- [`../docs/ingestion-parse-assistant.md`](../docs/ingestion-parse-assistant.md) — PDF extractor row