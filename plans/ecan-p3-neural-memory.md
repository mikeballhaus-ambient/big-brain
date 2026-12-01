# Plan — P3 OWM: todos, ledger, neural-memory MCP

**Status:** Implemented (P3.1–P3.5 in reference app).  
**Why:** ECAN’s offload story is incomplete if engineers only see checkpoints. Spec P3 is **checkpoints + todos + ledger**; optional **neural-memory MCP** exposes the same store on P2.

**UX target:** [`design/ecan-offloaded-cognition-ux.md`](../design/ecan-offloaded-cognition-ux.md)  
**Storage options:** [`design/ecan/owm-storage-options.md`](../design/ecan/owm-storage-options.md) — ship **hybrid E** (host canonical + MCP facade).

---

## Principles

1. **Host API owns canonical state** (SQLite in API `DATA_DIR`, same DB family as `owm_checkpoints`).
2. **Neural-memory MCP** is a thin stdio server: same auth scope as chat session; no second source of truth.
3. **Commit boundary** — todos/ledger mutations during CCP **commit** (or explicit MCP tools in execute) are auditable like checkpoints.
4. **Inspector first** — every phase must be visible in **plane manifest** and/or ECAN lab before we add “smart” todo inference.

---

## Data model (SQLite)

Extend OWM schema beside `owm_checkpoints` (see [`owm-store.ts`](../apps/api/src/ecan/owm-store.ts)):

### `owm_todos`

| Column | Type | Notes |
|--------|------|--------|
| `id` | TEXT PK | uuid |
| `session_id` | TEXT | chat / `ecanSessionId` |
| `agent_scope` | TEXT | default companion id (v1 single agent) |
| `turn_index_created` | INT | |
| `turn_index_updated` | INT | |
| `position` | INT | order within session |
| `title` | TEXT | short label |
| `status` | TEXT | `pending` \| `in_progress` \| `done` \| `cancelled` |
| `detail` | TEXT optional | JSON or plain |
| `provenance` | TEXT | `user` \| `orchestrator` \| `tool` \| `model_hypothesis` |

### `owm_ledger_events`

| Column | Type | Notes |
|--------|------|--------|
| `id` | TEXT PK | |
| `session_id` | TEXT | |
| `turn_index` | INT | |
| `event_type` | TEXT | e.g. `tool_result`, `todo_mutate`, `checkpoint_commit`, `user_edit`, `clarification` |
| `payload_json` | TEXT | redacted-safe preview |
| `created_at` | TEXT | ISO |

### Checkpoint JSON (optional v2 fields)

Add optional `openTodoIds`, `completedTodoIds` on `OwmCheckpoint` when todos exist (shared Zod update in `@big-brain/shared`).

---

## API (host — option A)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/v1/ecan/sessions/:id/todos` | List todos for session |
| PATCH | `/api/v1/ecan/sessions/:id/todos` | Upsert / reorder / status (orchestrator or future UI) |
| GET | `/api/v1/ecan/sessions/:id/ledger` | Recent ledger events (`?limit=`) |
| GET | `/api/v1/ecan/sessions/:id/turns/:turnIndex/trace` | **Turn trace** — program, manifest fields, checkpoint, todo delta, ledger slice |

Internal modules used by chat commit and MCP server (no duplicate logic).

---

## Neural-memory MCP preset (option B → E)

**Package:** in-repo stdio server e.g. `packages/mcp-neural-memory/` or `apps/mcp-neural-memory/` (Node, `@modelcontextprotocol/sdk`).

**Tools (v1 minimal):**

| Tool | Maps to |
|------|---------|
| `memory_checkpoint_list` | GET checkpoints |
| `memory_checkpoint_get` | One checkpoint by turn |
| `memory_todo_list` | GET todos |
| `memory_todo_mutate` | PATCH todos (schema: add, set_status, reorder) |
| `memory_ledger_append` | Insert ledger row (restricted event types) |

**Config:** MCP seed in [`mcp-defaults.ts`](../packages/shared/src/mcp-defaults.ts) — **enabled by default** on seed (toggle per chat tab).

**Catalog:** Add `bb.preset.neural-memory.v1` + signature row when preset ships.

**Security:** Session id passed in tool args → API validates caller context (same as chat `ecanSessionId`); no cross-session reads. SSRF N/A (stdio).

**CompetenceProgram.memory:** `readKeys` / `writeKeys` already include `checkpoint` / `session`; extend with `todo`, `ledger` when tools enabled.

---

## Runtime integration (CCP)

### Phase A — Todos + ledger (no MCP yet)

1. **Orchestrator seed** — optional empty todo list on new session; no LLM-invented todos until Phase B.
2. **Commit hook** — after assistant turn, append ledger `checkpoint_commit`; if product adds todos via rules (e.g. user message “remind me to…”), orchestrator creates todo rows with `provenance: orchestrator`.
3. **Manifest** — `owmCommit: { turnIndex, todoCount, ledgerEventsThisTurn }`, expand `competenceProgram` in SSE (full retrieve block).
4. **ECAN lab** — Sessions: tabs for Checkpoints | Todos | Ledger; Turn trace page.

### Phase B — Model/tool-mediated todos

1. Allow model to call **host-internal** todo mutate (not public HTTP) during tool loop **or** only via neural-memory MCP tools.
2. P4 audit: block todo writes with `provenance: model_hypothesis` under high-assurance unless template allows.
3. Chat inspector shows todo delta on the turn.

### Phase C — Neural-memory MCP wired

1. Ship preset; document in `local-ecan-testing.md`.
2. Chat: if neural-memory server enabled, `CompetenceProgram.tools` may include it; manifest flags `p3ViaMcp: true`.
3. Eval task: multi-step todo flow with OWM projection vs arm C.

---

## UI / ECAN lab

| Deliverable | Phase |
|-------------|-------|
| Chat **Cognition offload** expander (manifest + commit) | A |
| Lab **Turn trace** (`/ecan/turns` or query on Sessions) | A |
| Sessions **Todos** + **Ledger** tables | A |
| Catalog row for neural-memory | C |
| “P3 via MCP” badge in trace | C |

---

## Shared types

- `OwmTodo`, `OwmLedgerEvent`, `OwmTurnTrace`, `OwmCommitSummary` in `@big-brain/shared` / `ecan.ts`
- Extend `PlaneManifestSchema` with `owmCommit` (optional)

---

## Testing

- `npm run eval:ecan` — ledger append + todo mutate unit tests (no LLM)
- `npm run eval:ncp` — live task `owm-todo-multistep` (new JSON task)
- Manual: enable neural-memory MCP, two-turn todo, Sessions + Turn trace

---

## Suggested ship order

```text
P3.1  Schema + host GET APIs + lab Sessions tabs (todos/ledger empty OK)
P3.2  Manifest/trace + Chat cognition panel
P3.3  Commit-time ledger + orchestrator todo rules (minimal)
P3.4  Neural-memory MCP preset + catalog + demo doc
P3.5  Model/tool todo_mutate + high-assurance rules
```

**Depends on:** ECAN reference (checkpoints, CCP, lab) — done.  
**Does not block:** RAG, voices, Acquire.

---

## Out of scope (this plan)

- CRDT todos (option K in storage catalog)
- User todo UI in Chat (edit list like MCP toggles) — later
- Signed **program templates** for todo patterns — see offload doc phase 5
- Replacing SQLite with Redis for todos hot path

---

## Doc updates when coding starts

- [`docs/ecan-mapping.md`](../docs/ecan-mapping.md) — P3 tables, MCP preset, endpoints
- [`design/ecan-lab.md`](../design/ecan-lab.md) — Turn trace, Sessions tabs
- [`design/api-contracts.md`](../design/api-contracts.md) — REST shapes (if present)