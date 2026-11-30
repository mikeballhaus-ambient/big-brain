# Security, SSRF, and content rules

**Guide marker:** `FIXTURE-GUIDE-SEC`

## URL and API fetch (SSRF)

Before trusting remote ingest:

| Control | Rule |
|---------|------|
| Scheme | `https:` in production; dev may allow `http:` for localhost fixtures |
| Blocked targets | Loopback, metadata IPs, private ranges after DNS resolve |
| Dev allowlist | `URL_FETCH_ALLOWLIST_HOSTS` — only trusted fixture hostnames |
| Redirects | Limited hops; re-validate each |
| Size | Maximum response bytes |
| Timeout | Wall clock cap (~30s class) |

Checklist item: **SSRF blocks loopback unless dev allowlist** (`FIXTURE-TXT-04`).

## Git snapshot

- Host allowlist for GitHub domains.
- Skips `.env` and common credential paths.
- `GIT_SNAPSHOT_MAX_BYTES` total cap.
- PAT headers stored encrypted on disk — treat as secrets.

## File upload

- **`UPLOAD_MAX_BYTES`** caps each **Files** upload (`.pdf`, `.md`, …) — default **5 MiB** unless raised in API env.
- **`GIT_SNAPSHOT_MAX_BYTES`** applies only to **Acquire → Git** tree downloads — not PDF/file upload.
- Allowed extensions: `.txt`, `.md`, `.pdf`, `.doc`, `.docx`.
- Files served only via authenticated API paths, not static web root.

## Ingest copilot privacy

- Avoid sending API keys, credentials, or sensitive PII in text sent to **Suggest** unless intentional.
- Production should not log full suggestion prompts at info level.

## URL ingest legal

UI should record that the user confirms they have rights to copy and index remote content.

## v1 threat model

Single user on one machine. Logical separation by dataset id. Multi-tenant auth is future work.

## Dependencies

Keep HTML parsers and fetch libraries patched. Never execute scripts from fetched pages — extract text only.