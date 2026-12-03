# Security

## API snapshot headers

- User-supplied header names validated (no CRLF); block hop-by-hop / forbidden names (`Host`, `Cookie`, …).
- Values stored in `api_config_json` on disk — treat as secrets; no logging in production.

## Git snapshot (GitHub)

- Fetch host allowlist: `github.com`, `api.github.com`, `raw.githubusercontent.com` (SSRF).
- Optional `Authorization` / PAT via same header rules as API snapshot; stored in `git_config_json` — treat as secrets.
- Tree walk + raw files; `GIT_SNAPSHOT_MAX_BYTES` caps total fetched text; `maxFiles` and per-file byte cap apply; skips `.env` and common key paths.

## URL fetch (SSRF)

Before any production use of web fetch:

| Control | Rule |
|---------|------|
| Scheme allowlist | `https:` only (optional `http:` for localhost dev flag) |
| Blocklist hosts | `localhost`, `127.0.0.1`, `::1`, metadata IPs |
| Dev allowlist | `URL_FETCH_ALLOWLIST_HOSTS` — hostnames that skip private-IP checks (fixture server only; empty in prod) |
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

## MCP servers

User-configured MCP runs **only from the API** (see [`../design/mcp-servers.md`](../design/mcp-servers.md)).

| Control | Rule |
|---------|------|
| **Stdio transport** | User-supplied command/args; treat as **arbitrary code**; require explicit consent in UI; run with API process privileges (dev container / api container) |
| **HTTP/SSE transport** | Apply URL fetch SSRF rules (HTTPS, block private/metadata hosts, redirect cap, timeout, max response size) |
| **Fetch MCP (stdio)** | Runs **outside** API URL-validation; same trust model as other stdio servers — enable only if you accept its outbound fetches; prefer **Acquire URL** for indexed content with SSRF. With ECAN on, optional lab **`mcpToolArgPolicy`** allow/deny URL patterns (see [`design/mcp-tool-arg-policy.md`](../design/mcp-tool-arg-policy.md)). |
| **Filesystem MCP** | Scope via `--read-only` + allowed directory (`DATA_DIR` preset); still reveals file names and contents under that tree. Optional **`mcpToolArgPolicy`** path globs (e.g. deny `**/.env`) at P4 execute. |
| **SQLite MCP** | Default preset opens `data/db/big-brain.sqlite` (app metadata); `execute` can mutate — keep disabled until you need it. Optional **`deniedSqlTables`** / SQL pattern deny via `mcpToolArgPolicy`. |
| **Secrets** | Env vars and headers in `data/secrets/` or encrypted store—never commit, never log tool payloads at info level |
| **Tool results** | Truncate before re-injecting into LLM; cap rounds per chat turn |
| **Concurrency** | Limit active MCP sessions and parallel `call_tool` |

MCP is **not** Cursor’s MCP: Big Brain maintains its own server list for the embedded agent.