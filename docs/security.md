# Security

## URL fetch (SSRF)

Before any production use of web fetch:

| Control | Rule |
|---------|------|
| Scheme allowlist | `https:` only (optional `http:` for localhost dev flag) |
| Blocklist hosts | `localhost`, `127.0.0.1`, `::1`, metadata IPs |
| DNS rebinding | Resolve hostname; reject private/link-local ranges |
| Redirects | Cap count; re-validate each hop |
| Size | Max response bytes (e.g. 5–15 MB) |
| Timeout | Hard wall clock (e.g. 30s) |

## File upload

- Max file size per tier (config)
- MIME sniff + extension cross-check
- Virus scan (later / enterprise)
- Store outside web root; serve via API only

## Data isolation

- v1: single user on one machine — logical isolation by `datasetId` collections
- v2+: workspace id on every row; no cross-workspace retrieval

## LLM ingest copilot

- Don’t send credentials, API keys, or PII-heavy samples without user toggle
- Log suggestion prompts at debug level only

## Content legal

- UI acknowledgment on URL ingest: user confirms right to copy/index content

## Dependencies

- Keep fetch and HTML parsers patched; no `eval` on fetched scripts