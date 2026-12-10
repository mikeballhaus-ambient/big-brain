# Session todos (companion)

**Status:** Shipped · **Host SoT** in SQLite `companion_session_todos`; **OWM mirror** in `owm_todos` via `syncOwmTodosFromForeignList`

## Product rule

**Session todos are not an ECAN-only feature.** Any chat tab with a stable session id may list and update todos whether or not ECAN reference mode is on.

| Layer | Role |
|-------|------|
| **Host SoT** | `companion_session_todos` — keyed by **`(owmSessionId, agentScope)`**; agent + Chat UI use these UUIDs |
| **API** | `GET/PATCH /api/v1/sessions/:sessionId/todos` — chat **tab** id in URL; resolves to OWM partition |
| **MCP** | `Session todos` preset (`todo_list`, `todo_add`, `todo_set_status`, `todo_remove`) |
| **Chat UI** | Session todos card on every tab |
| **OWM mirror** | After mutating host writes, `syncBbOwmTodosFromHost` → `syncOwmTodosFromForeignList` (`bbTodoId=` in OWM `detail`) for checkpoints / turn trace / lab |

Checkpoints, ledger, and plane manifest remain ECAN-gated. Companion checklist is **host offload**; ECAN audits the **mirror**.

Framework contract: [ecan-framework `host-session-todos.md`](https://github.com/mikeballhaus-ambient/ecan-framework/blob/master/packages/ecan-node/docs/host-session-todos.md).

## Session id + agent scope

Chat sends the Dexie **tab** id as `ecanSessionId`. [`resolveBbOwmContext`](../apps/api/src/ecan/bb-owm-session-scope.ts) maps:

| Chat tab | `owmSessionId` | `agentScope` |
|----------|----------------|--------------|
| Parent companion | tab UUID | `companion` |
| Active delegation child | **parent** session UUID | `delegate.<delegationId>` |

Host todos and OWM sync / Neural projection use that partition so a spawned sub-agent keeps a **separate checklist** under the same ECAN session (void `runId` + `agentId` pattern).

**Neural projection** builds Session todos lines from **`listHostTodos`**, never from `listOwmTodos` (OWM UUIDs may differ via id map). `todoToolName: todo_list`, `recallToolName: memory_ledger_get`.

**Orchestrator seed (no LLM):** Regex may add one todo from `remind me to …` / `todo: …` into **host** SoT, then sync. Skips when the user names MCP todo tools; skips duplicate open titles.

The API **injects** the chat tab id into every `todo_*` MCP call; handlers resolve `(owmSessionId, agentScope)` server-side.

## Agent workflow

| Tool | Use when |
|------|-----------|
| `todo_list` | Read **full UUID** ids and statuses before updates. |
| `todo_add` | New tasks for this tab / agent scope. |
| `todo_set_status` | Mark `in_progress`, `done`, or single-item `cancelled` — **exact UUIDs only**. |
| `todo_remove` | Dismiss open items (`ids`) or **`cancelAllOpen: true`**. |

**Remove = cancel**, not hard delete. Chat **open** list shows `pending` and `in_progress`.

**Fail-closed mutates:** Unknown update ids → HTTP **400** with `missingIds`. ECAN tool offload attaches host **`digest.todos`** (full ids) on pointers; Neural memory uses registry **`digestSummary`** lines.

## References

- Host store: [`apps/api/src/session-todos/host-todo-store.ts`](../apps/api/src/session-todos/host-todo-store.ts)
- Sync: [`apps/api/src/ecan/bb-owm-todo-sync.ts`](../apps/api/src/ecan/bb-owm-todo-sync.ts)
- MCP: [`scripts/mcp-todo-server.mjs`](../scripts/mcp-todo-server.mjs)
- Delegation: [`session-delegation.md`](session-delegation.md)
