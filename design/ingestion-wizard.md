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

### Step 4 — Preview

- Table: first 10 chunks (truncated body, metadata columns)
- “Regenerate preview” after edits (no embed)

### Step 5 — Approve & ingest

- Primary button: **Approve & ingest**
- Creates `IngestJob`; user returns to dataset detail with job progress
- Secondary: Save draft parse profile without ingest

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