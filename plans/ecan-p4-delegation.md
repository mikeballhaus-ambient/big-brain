# Plan — P4 delegation MCP (UI sub-sessions, single LLM)

**Status:** D1–D4 shipped (UI tab spawn + serial LLM + delegate program templates) · **Design:** [`design/session-delegation.md`](../design/session-delegation.md), [`design/ecan-delegation-mcp.md`](../design/ecan-delegation-mcp.md)

**Why now:** Catalog v2 signs parent turn shape (templates + datasets). The next assurance gap is **authorized offload to another chat tab** without rogue child instructions or blocked spawn regex false positives — on **one** `llm-chat` connection.

---

## Principles

1. **Foundation first** — API + MCP + queue + tests without full Chat polish.
2. **P4 after** — wire catalog templates and audit only once manifest schema is stable.
3. **Tool names** — `delegation_*` only (never `delegate_agent`, `spawn_*`, etc.).

---

## Phase D1 — Host delegation store + MCP facade

| Item | Deliverable |
|------|-------------|
| SQLite | `ecan_delegations` (id, parentSessionId, childSessionId, status, manifestJson, resultJson, timestamps) |
| API | `POST/GET /api/v1/sessions/delegations` (companion; ECAN aud bolt-on) |
| MCP | `scripts/mcp-delegation-server.mjs` — `delegation_request_tab`, `delegation_submit_result` |
| Seed | `DEFAULT_MCP_DELEGATION_SERVER_SEED` in `packages/shared` (disabled by default) |
| Tests | `eval:ecan` scenarios: manifest schema reject; complete only from bound child |

**Exit:** `curl` + MCP stdio probe can create task and complete with mock child session id.

---

## Phase D2 — Serial LLM + child chat run

| Item | Deliverable |
|------|-------------|
| Queue | `LlmChatSerialQueue` wrapping existing stream path |
| Runner | Host option to run one child turn after UI acknowledges tab (or manual “Run delegated task” API) |
| Ledger | Append `delegation_requested` / `delegation_completed` on parent session |

**Exit:** Two sessions, one after the other on same vLLM — no overlap.

---

## Phase D3 — Web UI tab spawn

| Item | Deliverable |
|------|-------------|
| WS | Event `delegation.tab_requested` on `/api/v1/ws` |
| Web | Handler in Chat shell: `createSession()`, apply frozen scopes, set `delegationMeta` on record |
| UX | Banner on child tab; link back to parent |

**Exit:** Live demo: parent tool call opens second tab with correct scopes.

---

## Phase D4 — P4 + catalog

| Item | Deliverable |
|------|-------------|
| Templates | `bb.program.delegate-parent.v1`, `bb.program.delegate-child.v1` in `gen-competence-catalog.mjs` |
| Catalog | `bb.preset.delegation.v1` |
| Audit | Child turns forced to child template; parent high-assurance requires delegate-parent template to expose delegation MCP only |
| P4 | Allow delegation tools when manifest valid; keep blocking third-party spawn tools |
| Eval | `rogue-spawn-live` unchanged; add `delegation-allowed-live`, `delegation-child-scope-block` |

**Exit:** High-assurance golden paths green; local runbook section in `docs/local-ecan-testing.md`.

---

## Open decisions

| # | Question | Default |
|---|----------|---------|
| 1 | Auto-run child first turn or wait for user? | Auto-inject `taskBrief` as user message when tab opens |
| 2 | Enable delegation MCP in high-assurance? | Yes when catalog-signed; HA blocks rogue spawn, not signed delegation/todo MCP |
| 3 | Where to store child messages? | Dexie only v1; API stores delegation rows only |

---

## Dependencies

- Competence catalog v2 (shipped)
- WebSocket catalog (runtime / ingest patterns exist)
- OWM ledger (append events on parent session)