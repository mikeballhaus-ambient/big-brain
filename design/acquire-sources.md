# Acquire — PDF, SQLite, URL, REST API, Git

**Shipped:** `file` / **Files** tab (`.txt`, `.md`, `.pdf`, `.doc`, `.docx`), `url`, `feed` (RSS/Atom snapshot), `git` (GitHub archive snapshot), `sqlite` (per-table extract), `api` (JSON snapshot).

## Git — GitHub tree snapshot (v1)

- `kind: git` — `github.com` repo URL → GitHub API tree walk + `raw.githubusercontent.com` per file (no full-repo zip).
- Large repos (e.g. THE-LAB): use **path prefix** (`docs/`, `plans/`) and lower **max files**; skips `node_modules`, `.git`, `dist`, …
- Text paths: docs + common source extensions (`.md`, `.ts`, `.py`, …), plus `README`, `LICENSE`, etc.; skips obvious secret filenames (`.env`, keys).
- Optional `headers[]` for private repos (`Authorization: Bearer …`); total snapshot bytes capped by `GIT_SNAPSHOT_MAX_BYTES` (default 32 MB).
- Test: `npm run test:git-snapshot` (public `octocat/Hello-World`, ref `master`).

## Feed (RSS / Atom) — snapshot (v1)

- `kind: feed` — one feed URL → normalized text (`## Entry N` blocks).
- SSRF same as URL; `maxEntries` (default 50, max 100); optional `headers[]`.
- Mock: `npm run fixtures:feed` → `http://127.0.0.1:9082/ag-updates.rss.xml`

## REST API — snapshot (v1)

- `kind: api` — one GET endpoint per source.
- SSRF rules same as URL fetch; optional `headers[]` (`name` / `value`) on snapshot requests (stored in `api_config_json` — single-user v1; treat values as secrets).
- JSON → normalized markdown-style text (`items[]` supported).
- Mock: `npm run fixtures:api` → `http://127.0.0.1:9081/v1/crops`.

## SQLite

Upload → list tables → select → process → build ingest text. **No join inference.**

## PDF / URL / file

See `api-contracts.md`.