# Acquire — source types and behavior

**Guide marker:** `FIXTURE-GUIDE-ACQUIRE`

Acquire is **pillar 1**: get text into the system **without indexing**. Ingest is always a separate, user-approved step.

## Supported source kinds (overview)

| Kind | Typical use | Extract output |
|------|-------------|----------------|
| **Files** | `.txt`, `.md`, `.pdf`, `.doc`, `.docx` | `extract.txt` under `data/blobs/sources/` |
| **URL** | Single HTTPS page | HTML → main text; scripts stripped |
| **API** | REST JSON endpoint snapshot | Normalized text/JSONL artifact |
| **Feed** | RSS/Atom | Entries flattened to text |
| **Git** | Public GitHub repo tree | Selected paths via raw fetch (size caps) |
| **SQLite** | `.sqlite` upload | Per-table markdown dumps (multi-file joins planned) |

**PDF / Word:** **Shipped** on **Grow → Acquire → Files** — `.pdf`, `.doc`, `.docx` (text extract to `extract.txt`; not OCR for scanned/image-only pages). **`.txt` / `.md`** remain the most predictable. Upload size is capped by **`UPLOAD_MAX_BYTES`** on the API (default **5 MiB**) — not the Git snapshot byte limit.

## Files

- Upload from **Grow → Acquire → Files** or dataset **Add source**.
- **PDF / Word** are supported (text extract; image-only scans may be empty). Plain `.txt` / `.md` are the most predictable.
- File upload size cap: **`UPLOAD_MAX_BYTES`** (API default **5 MiB**) — separate from **Git** snapshot caps.
- Store path is never directly web-served; download via API only.

## URLs

- Production path expects **HTTPS** and SSRF protections (see security guide).
- **Development:** `ALLOW_HTTP_URL_FETCH` and `URL_FETCH_ALLOWLIST_HOSTS` allow localhost fixture servers (`npm run fixtures:http`, etc.).
- User should confirm they have the right to index fetched content.
- Redirects are capped; private IP targets are blocked after DNS resolution (except dev allowlist hosts).

## REST API snapshot

- Configure URL, method, optional headers (stored as secrets — not logged).
- One configuration = one source row.
- Same SSRF and size rules as URL fetch.

## RSS / Atom feeds

- Cap on number of entries ingested per snapshot.
- Useful for changelogs and release notes that update over time (re-acquire + re-ingest to refresh).

## GitHub (git snapshot)

- Allowlisted hosts: `github.com`, `api.github.com`, `raw.githubusercontent.com`.
- Walks repository tree; skips common secret paths (`.env`, keys).
- **`GIT_SNAPSHOT_MAX_BYTES`** caps total downloaded text — use **path prefix** on large monorepos.
- Optional PAT in headers for private repos (treat as secret).

## SQLite

- Upload database file; introspect schema; select tables to export as text.
- **Joins across multiple SQLite files** are planned but not required for MVP demos.

## Checklist — add a file to the brain (text, PDF, or Word)

**Guide marker for eval:** `FIXTURE-GUIDE-PDF-STEPS`

When the user asks how to acquire and ingest a **PDF** (or any file) into the brain, or asks for the **complete** / **six step** process, answer with this **numbered list (1.–6.) only** — not prose paragraphs or invented extra steps:

1. **Settings → Runtime** — wait until the LLM is **ready** (ingest needs embeddings).
2. **Grow → Acquire** — pick or create a **dataset**; open the **Files** tab.
3. **Upload** the file (e.g. `.pdf`) — wait until the source extract status is **ready** (`failed` = password PDF, corrupt file, empty extract, or file over upload limit).
4. **Grow → Ingest** — select the source → preview chunks → **Approve & ingest** until the job is **done** (chunk count &gt; 0).
5. **Agent → Knowledge** — **attach** the dataset (additive; does not replace other datasets).
6. **Chat** — **Knowledge** accordion: turn retrieval **on** and **check** that dataset; ask your question.

**Acquire does not write vectors.** **Ingest** indexes into Chroma. You do **not** attach raw PDFs to the agent — only indexed datasets.

Detach on Agent only stops the agent from querying; ingest data stays in Chroma until you delete the dataset.

## Do not confuse Git byte caps with PDF upload

- **`GIT_SNAPSHOT_MAX_BYTES`** and **path prefix** apply only to **Grow → Acquire → Git** (GitHub tree snapshot) — **not** to PDF or other **Files** uploads.
- There is **no** `--max-bytes` flag on the Files/PDF Acquire UI. Large PDFs: split the doc, export `.txt`/`.md`, or raise **`UPLOAD_MAX_BYTES`** and restart the API.

## After acquire

| Status | Meaning | Next step |
|--------|---------|-----------|
| `pending` / `running` | Extract in progress | Wait |
| `ready` | Text artifact available | **Grow → Ingest** |
| `failed` | Password PDF, corrupt file, blocked URL, etc. | Read error; fix source |

## Tips for good corpora

- Prefer **one topic per dataset** (e.g. “HR policies”, “API reference”) for cleaner RAG labels.
- Multiple **sources per dataset** are fine — e.g. ten markdown files in one “Engineering handbook” dataset.
- For web pages, use stable URLs; dynamic SPAs may yield thin extract unless main content is in HTML.