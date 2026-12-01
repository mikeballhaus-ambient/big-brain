# User-configured MCP servers

**Status:** Design (next major feature) · **Implementation:** [`../plans/mcp-implementation.md`](../plans/mcp-implementation.md)

## Problem

Chat today is **RAG + local Qwen** only: no tools, no agent loop. Users want **MCP servers** (filesystem, GitHub, custom APIs) wired into **Big Brain’s agent**, configured in-product—not only in Cursor.

## Goals (v1)

| Goal | Notes |
|------|--------|
| **User-owned config** | Add, edit, enable/disable MCP servers in the UI; persisted in SQLite `mcp_servers` (one-time seed from `data/mcp-servers.json`) |
| **Tool loop in chat** | When enabled, API runs OpenAI-style **tool calls** against vLLM and executes via MCP |
| **Composable with RAG** | Same turn can use dataset retrieval **and** MCP tools; user toggles servers per chat tab (mirror knowledge datasets) |
| **Local-first** | Single user, one machine; no cloud MCP broker required |

## Non-goals (v1)

- Replacing or syncing **Cursor’s** MCP config automatically (optional import later)
- Hosting MCP servers inside **`llm-chat`**
- Multi-tenant secrets vault or OAuth broker for arbitrary SaaS
- Ungrounded autonomous agents (no tool loop without user message)

## Architecture

```mermaid
sequenceDiagram
  participant Web
  participant API
  participant MCP as MCP client
  participant LLM as llm-chat vLLM
  participant S as MCP server

  Web->>API: POST /chat/stream (messages, datasetIds, mcpServerIds)
  API->>API: RAG retrieve optional
  API->>MCP: list_tools enabled servers
  MCP->>S: tools/list
  API->>LLM: chat/completions + tools + system
  LLM-->>API: tool_calls
  API->>MCP: call_tool
  MCP->>S: tools/call
  S-->>MCP: result
  API->>LLM: tool results + continue
  LLM-->>API: stream tokens
  API-->>Web: SSE token, tool events, done
```

| Layer | Responsibility |
|-------|----------------|
| **Web** | MCP settings CRUD; per-chat “Tools for this session” toggles |
| **API** | `mcp-runtime-pool.ts` — one live client per server id until API shutdown; chat **borrows** pooled clients (no per-turn spawn) |
| **MCP server processes** | User-provided; **stdio** on API host (dev container) or **HTTP/SSE** URL |
| **LLM** | Qwen3 via vLLM `/v1/chat/completions` with `tools` (capability verify per manifest) |

**Boundary:** Browser never talks to MCP directly. API is the only client (same as Chroma/LLM).

## Data model (sketch)

```ts
type McpTransport = "stdio" | "http";

type McpServerConfig = {
  id: string; // uuid
  name: string; // display name
  enabled: boolean; // global on/off
  transport: McpTransport;
  // stdio
  command?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>; // values or ${SECRET_KEY} refs
  // http — subject to SSRF policy in docs/security.md
  url?: string;
  headers?: { name: string; value: string }[];
  createdAt: string;
  updatedAt: string;
};

type McpServerStatus = {
  id: string;
  connected: boolean;
  lastError?: string;
  toolCount?: number;
  toolsPreview?: { name: string; description?: string }[];
};
```

**Chat request extension:**

```ts
// ChatStreamRequest (additive)
mcpServerIds?: string[]; // subset of enabled configs for this turn
useTools?: boolean; // default true when mcpServerIds non-empty
```

**Agent defaults:** `companion.defaultMcpServerIds[]` on the agent profile (warmup / recommendations). **New chat tabs** default to **all enabled MCP servers** selected in Tools for this chat unless the tab has saved scope.

**Persistence:** SQLite table `mcp_servers` or JSON under `data/mcp/servers.json` v1; secrets in `data/secrets/mcp.env` (gitignored), referenced by id from env map.

**Recommended presets** (seeded on API boot when missing; all **enabled** by default; companion `defaultMcpServerIds` selects all four for new chat tabs):

| Preset | Command | Role |
|--------|---------|------|
| **Time** | `uvx mcp-server-time` | Live clock / timezones (tool-loop smoke test) |
| **Filesystem (data, read-only)** | `npx -y @modelcontextprotocol/server-filesystem@2.3.0 $DATA_DIR --read-only` | Pin 2.x so `--read-only` is honored (unpinned npx may use 1.x and log spurious path warnings) |
| **SQLite (app database)** | `npx -y mcp-server-sqlite-npx …/db/big-brain.sqlite` (THE-LAB `the-lab-db` pattern) | Metadata queries; avoid `uvx mcp-server-sqlite` (Python SDK 2.x crash) |
| **Fetch (web URL)** | `uvx mcp-server-fetch` | One-off HTTPS page reads; use **Acquire URL** for indexed knowledge |

Paths use `DATA_DIR` at seed time. Requires `uv`/`uvx` and `npx` on the API host. Manual: `npm run seed:mcp` or **Add recommended** in UI (`POST /api/v1/mcp/servers/ensure-defaults`).

## UI (sketch)

| Surface | Behavior |
|---------|----------|
| **Configure → Tools & MCP** (new route) | List servers; add wizard (stdio vs URL); **Test connection** → list tools; enable toggle |
| **Chat** | Accordion **Tools for this chat** (optional; parallel to Knowledge) |
| **SSE** | Events: `tool_call_start`, `tool_call_done`, `tool_error` (for transparency; optional collapse in UI) |

## LLM / Qwen

- Use OpenAI-compatible **`tools`** + **`tool_choice`** on vLLM.
- **Verify** Qwen3-Instruct-2507 tool-calling quality on manifest default; if weak, document `balanced` tier for “tools on” mode.
- **Limits:** `maxToolRounds` (e.g. 5), `toolCallTimeoutMs`, max tool result chars injected back into context.

System prompt addition when tools enabled (`companion-voice.ts`, applied after `list_tools`):

- Lists exact callable tool names for the turn.
- Requires Time tools for clock questions (no guessing).
- Separates MCP from RAG/Acquire; retrieved guide text must not override MCP availability.

## Security

See [`../docs/security.md`](../docs/security.md) § MCP servers. Summary:

| Risk | Control |
|------|---------|
| **Stdio = arbitrary code** | Explicit user consent copy; only paths/commands user enters; optional “trusted commands” allowlist later |
| **HTTP MCP SSRF** | Same family as URL ingest: HTTPS, no private IPs, redirect cap, timeout/size |
| **Secrets in env/headers** | No logging; store outside repo; mask in UI |
| **Prompt injection via tool output** | Truncate/sanitize tool results; show user which tools ran |
| **Denial of service** | Pooled stdio processes (not one spawn per chat turn); per-call timeout |

## API contracts (planned)

See [`api-contracts.md`](api-contracts.md) § MCP.

## Phasing

| Phase | Deliverable |
|-------|----------------|
| **M1** | CRUD + test connection + list tools (no chat) |
| **M2** | Chat tool loop, one stdio server, SSE tool events |
| **M3** | Per-chat server toggles; multi-server tool name prefix |
| **M5** | `McpRuntimePool` — warm companion defaults on boot; evict on PATCH/DELETE; shutdown on SIGINT/SIGTERM |
| **M4** | HTTP transport + SSRF; import MCP JSON snippet |

## Open decisions

1. **stdio in Compose:** Run MCP children in **api** container vs host—dev container must have user’s `npx`/node on PATH.
2. **Tool namespace:** Prefix `serverName__toolName` when merging multiple servers.
3. **Persistence format:** SQLite vs JSON for v1 speed.

## Related docs

- [`../docs/chat-and-rag.md`](../docs/chat-and-rag.md) — extend with tools mode
- [`../docs/inference-runtime.md`](../docs/inference-runtime.md) — vLLM tools flag
- [`configuration-journey.md`](configuration-journey.md) — fourth pillar “Extend” (optional nav)