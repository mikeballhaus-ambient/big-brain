# Session todos (companion)

**Status:** Shipped · Storage: SQLite `owm_todos` (same table ECAN lab uses)

## Product rule

**Session todos are not an ECAN-only feature.** Any chat tab with a stable session id may list and update todos whether or not ECAN reference mode is on.

| Layer | Role |
|-------|------|
| **API** | `GET/PATCH /api/v1/sessions/:sessionId/todos` — always available |
| **MCP** | `Session todos` preset (`todo_list`, `todo_add`, `todo_set_status`) |
| **Chat UI** | Session todos card on every tab |
| **ECAN** | When reference mode is on, same data gets assurance on mutate (`high-assurance` provenance rules) and appears in checkpoints / turn trace |

Checkpoints, ledger, and plane manifest remain ECAN-gated; todos are **companion offload** that ECAN can audit when enabled.

## Session id

Chat sends the Dexie tab id as `ecanSessionId` on every stream request so tools and “remind me to …” rules share one key.

## References

- MCP: [`scripts/mcp-todo-server.mjs`](../scripts/mcp-todo-server.mjs)
- Plan (delegation): [`ecan-delegation-mcp.md`](ecan-delegation-mcp.md)