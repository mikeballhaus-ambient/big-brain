# MCP servers — implementation plan

**Status:** **v1 complete** (M1–M5 shipped). This doc is the delivery checklist; new MCP work belongs under **Later** in [`../docs/roadmap.md`](../docs/roadmap.md).

**Design:** [`../design/mcp-servers.md`](../design/mcp-servers.md)

## Prerequisites

- [x] vLLM **`llm-chat`** service: `--enable-auto-tool-choice` + `--tool-call-parser hermes` (Qwen3 Instruct) in `runtime/compose/compose.yml`
- [x] Add `@modelcontextprotocol/sdk` to `apps/api` (evaluate bundle size / ESM)

## M1 — Configure & probe (no chat tools) ✅

| Task | Notes |
|------|--------|
| Schema + store | `McpServerConfig` in `packages/shared`; persist in `data/` |
| Routes | `GET/POST/PATCH/DELETE /api/v1/mcp/servers`, `POST .../:id/test` |
| MCP manager | Spawn stdio transport; `list_tools`; teardown on test complete |
| Web | **Configure → Tools & MCP** list + add/edit form + Test button |
| Docs | Security § updated; api-contracts |

**Done when:** User can save a stdio MCP server and see tool names from Test.

## M2 — Chat agent loop ✅

| Task | Notes |
|------|--------|
| Extend `ChatStreamRequest` | `mcpServerIds`, `useTools` |
| Tool schema builder | Map MCP tools → OpenAI tool definitions |
| Loop in `chat.ts` | After RAG prompt: call LLM with tools; on `tool_calls`, MCP `call_tool`, append results, repeat until done or cap |
| SSE | `tool_call_start`, `tool_call_done`, `tool_error` |
| Web | Show tool activity in chat (collapsible) |

**Done when:** Chat can call one known MCP tool (e.g. echo/time) end-to-end.

## M3 — Session toggles & multi-server ✅

| Task | Notes |
|------|--------|
| Chat UI accordion | Mirror `ChatKnowledgeAccordion` pattern |
| IndexedDB per tab | `enabledMcpServerIds` on `ChatSessionRecord` |
| Multi-server merge | Prefix tool names; dedupe collisions |

## M4 — HTTP MCP + polish ✅

| Task | Notes |
|------|--------|
| HTTP/SSE client transport | SSRF module reuse from URL fetch |
| Import helper | Paste Cursor-style `mcp.json` fragment → create rows |
| Companion defaults | Optional default MCP ids on agent profile |

## Test plan

- Unit: tool schema merge, prefix, request validation
- Integration: mock stdio MCP server in `scripts/`
- Manual: filesystem MCP read-only path; GitHub MCP with PAT in secrets file

## M5 — Runtime pool (LAB-aligned) ✅

| Task | Notes |
|------|--------|
| `mcp-runtime-pool.ts` | One client per server id; reconnect when `updatedAt`/connection fields change |
| Chat + probe | `acquire` / `acquireMany` — no `close()` after each turn |
| Lifecycle | Evict on PATCH/DELETE (and preset repair); `shutdown()` on API stop |
| Boot | `scheduleMcpWarmupOnBoot` for companion `defaultMcpServerIds` |

## Out of scope until later

- OAuth for remote MCP
- Tool approval modal per call (v2: “always allow this tool”)
- Idle TTL eviction (optional; LAB keeps processes until process exit)