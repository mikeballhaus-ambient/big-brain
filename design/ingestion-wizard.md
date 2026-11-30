# Ingestion wizard (UX)

Part of the **Grow brain** journey — **Pillar 2 (Ingest)** after **Pillar 1 (Acquire)**. Full stepped flow: [`configuration-journey.md`](configuration-journey.md).

## Goals

- Non-expert can add knowledge without understanding chunking
- Expert can override parse profile fields
- **No silent index** — always show preview before commit

## Wizard steps — new source

### Step 1 — Source type

| Control | Behavior |
|---------|----------|
| **File** | Drag-drop or file picker; show name, size |
| **URL** | Text input + “Fetch preview” (does not ingest) |

Validation: URL format; file size limit message.

### Step 2 — Extract (automatic)

- Progress: `Extracting…`
- On success: show stats (pages, chars, headings found)
- On failure: actionable error (unsupported type, fetch blocked)

### Step 3 — Parse assist (optional but recommended)

| Control | Behavior |
|---------|----------|
| **Suggest with model** | Calls `POST .../suggest`; fills form from JSON |
| Manual overrides | Accordion: content type, chunk method, sizes, overlap |
| Web-only | `mainContentSelector`, depth (disabled until v2) |

Show model **warnings** and **rationale** in a Message component.

### Step 4 — Preview (per source)

- Source list with status: Needs review → Previewed → Approved → Indexed
- User picks each non-indexed source; **Preview chunks** (table, first 10)
- Chunk settings per source (suggest + manual overrides)
- **Bulk (shipped):** **Approve all with defaults** — runs preview API per pending source using default chunking (paragraph / 1200 / 150), marks approved when chunk count &gt; 0. **Approve all & ingest** — same, then explicit batch commit (still user-initiated; not silent index). Failed previews stay unapproved.
- **Bulk re-ingest (shipped):** Under **Already indexed**, same pair — **Approve all with defaults** / **Approve all & re-ingest** — preview + approve indexed sources, then batch `commit` per source (replaces vectors for each `sourceId`). **Ready to re-ingest** card when every indexed source is approved.

### Step 5 — Approve (per source) then ingest (dataset)

- **Approve this source** — locks chunking for that source (no embed yet); advances to next pending source
- **Ingest all N sources** appears only when every pending source is approved
- Batch commit runs one job per source; auto-attach dataset to agent after batch

### Step 6 — Attach to brain (compound)

- Show agents with checkboxes; **pre-check** agents that already include this dataset
- For new dataset: default **attach to primary agent** without removing other `datasetIds`
- Copy: **“Existing knowledge on this agent is unchanged.”**
- See [`../docs/compound-knowledge.md`](../docs/compound-knowledge.md)

## Dataset detail (ongoing)

- Source list with status badges
- **Compound brain:** read-only list of chunk counts
- **Re-index all** when parse profile version bumps

## PrimeVue components (candidates)

- `Steps` for wizard
- `FileUpload`
- `DataTable` for chunk preview
- `ProgressBar` / `ProgressSpinner` for jobs
- `Tag` for job state