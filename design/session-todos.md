# Session todos (companion)

**Status:** Shipped · Storage: SQLite `owm_todos` (same table ECAN lab uses)

## Product rule

**Session todos are not an ECAN-only feature.** Any chat tab with a stable session id may list and update todos whether or not ECAN reference mode is on.

| Layer | Role |
|-------|------|
| **API** | `GET/PATCH /api/v1/sessions/:sessionId/todos` — always available |
| **MCP** | `Session todos` preset (`todo_list`, `todo_add`, `todo_set_status`, `todo_remove`) |
| **Chat UI** | Session todos card on every tab |
| **ECAN** | When reference mode is on, same data gets assurance on mutate (`high-assurance` provenance rules) and appears in checkpoints / turn trace |

Checkpoints, ledger, and plane manifest remain ECAN-gated; todos are **companion offload** that ECAN can audit when enabled.

## Session id

Chat sends the Dexie tab id as `ecanSessionId` on every stream request so tools and “remind me to …” / `todo:` rules share one key.

**Orchestrator seed (no LLM):** On turn commit, a regex may add one todo from `remind me to …` or `todo: …`. It **does not** run when the user message names MCP todo tools (`todo_add`, `todo_remove`, …), and it **skips** if an open todo already has the same title (quotes stripped) — avoids duplicates when tools already applied the request.

The API **injects** that id into every `todo_*` MCP call (and prints it in the MCP system block when Session todos is enabled) so the model cannot write todos under a wrong UUID.

## Agent workflow

| Tool | Use when |
|------|-----------|
| `todo_list` | Read **full UUID** ids and statuses before updates. |
| `todo_add` | New tasks for this tab. |
| `todo_set_status` | Mark `in_progress`, `done`, or single-item `cancelled` — **exact UUIDs only**. |
| `todo_remove` | Dismiss one or more open items (`ids`) or **`cancelAllOpen: true`** before a fresh list. Junk/truncated ids are rejected (never treated as cancel-all). |

**Remove = cancel**, not hard delete: rows stay in SQLite for ECAN / delegation history; the Chat **open** list only shows `pending` and `in_progress`.

**Replace the whole open list:** `todo_remove` with `cancelAllOpen: true`, then `todo_add`.

`PATCH` `/api/v1/sessions/:sessionId/todos` (companion); MCP uses `provenance: "tool"`.

**Fail-closed mutates:** Unknown update ids return HTTP **400** with `missingIds` (no soft no-op success). With ECAN tool offload, `todo_list` / mutate results include a host **`digest.todos`** (full ids) on the pointer so the next hop can call `todo_set_status` without recalling the full ledger body.

## References

- MCP: [`scripts/mcp-todo-server.mjs`](../scripts/mcp-todo-server.mjs)
- Plan (delegation): [`ecan-delegation-mcp.md`](ecan-delegation-mcp.md)