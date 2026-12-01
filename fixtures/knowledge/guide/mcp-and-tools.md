# MCP tools in chat

**Guide marker:** `FIXTURE-GUIDE-MCP`

## What MCP does here

Big Brain connects to **user-configured MCP servers** (stdio or HTTP) from the API — not from the browser. Chat can run an **agent tool loop**: the LLM may call tools (Time, read-only filesystem under `data/`, app SQLite, fetch URL, etc.) alongside **RAG**.

| Layer | Role |
|-------|------|
| **Tools & MCP** (`/settings/mcp`; linked from Home **Configure**) | Create, edit, test, enable servers globally |
| **Chat → Tools accordion** | Per-tab enable list (like Knowledge datasets) |
| **Agent → Instructions → default tools for new chats** | New chat tabs start with those MCP servers selected |

## Shipped presets (typical dev workspace)

- **Time** — `uvx mcp-server-time`
- **Filesystem (data, read-only)** — `npx` filesystem server on `DATA_DIR`
- **SQLite (app database)** — read-only queries on `data/db/big-brain.sqlite`
- **Fetch (web URL)** — one-off HTTPS fetch (not RAG ingest)

Preset MCP servers are stored in SQLite table `mcp_servers` inside `data/db/big-brain.sqlite`. On first boot, `data/mcp-servers.json` is imported once if present. Boot may seed or repair presets (e.g. SQLite via `mcp-server-sqlite-npx`).

## Runtime pool

MCP **stdio processes stay connected** for the life of the API (pooled), similar to THE-LAB — not spawned fresh on every chat message. Editing or deleting a server in settings **evicts** its pool entry. API shutdown closes all MCP clients.

## Streaming with tools

When tools are enabled, the LLM loop uses **non-streaming** completions per round; the UI still shows progress and may chunk the final assistant text. Plain chat (no tools) uses token streaming from vLLM.

## RAG vs MCP

- **RAG** = indexed datasets (Chroma), toggled in **Knowledge**.
- **MCP** = live tools, toggled in **Tools**.
- Both can be on in one turn. System rules tell the model not to confuse attaching MCP with Acquire/ingest.

## Security (summary)

- Stdio runs only commands the user configured.
- HTTP MCP URLs use SSRF rules (like URL ingest).
- Tool output is truncated before re-entering the prompt.

See **`guide/security-and-legal.md`** for more.