# Session delegation (companion)

**Status:** D1–D4 shipped (API + MCP + WS + serial LLM + Chat tab handler) · **ECAN bolt-on:** [`ecan-delegation-mcp.md`](ecan-delegation-mcp.md)

## Product rule (same pattern as todos)

**Delegation is a companion capability.** It must work when ECAN reference mode is **off**. ECAN **bolts on** stricter manifest checks when reference + high-assurance are enabled—demonstrating adoptable assurance over existing tools, not a separate product mode.

| Mode | Behavior |
|------|----------|
| **Companion** | Structured `delegation_request_tab` → host persists task → WebSocket prompts UI for child tab → `delegation_submit_result` |
| **ECAN standard** | Same path; P4 blocks rogue spawn names; `delegation_*` tools exempt |
| **ECAN high-assurance** | Host requires `childProgramTemplateId`, signed datasets/MCP ⊆ template |

## API (always on)

| Method | Path |
|--------|------|
| POST | `/api/v1/sessions/delegations` |
| GET | `/api/v1/sessions/delegations?parentSessionId=` |
| GET | `/api/v1/sessions/delegations/:id` |
| PATCH | `/api/v1/sessions/delegations/:id` — bind `childSessionId` |
| POST | `/api/v1/sessions/delegations/:id/complete` |

Storage: `session_delegations` (SQLite). Parent ledger events: `delegation_requested`, `delegation_completed` (companion-visible when ledger is read).

## MCP

Preset **Session delegation** → `scripts/mcp-delegation-server.mjs`. Catalog: `bb.preset.delegation.v1` when ECAN catalog signing is used.

## WebSocket

- `delegation.tab_requested` — UI should open/bind child tab (D3).
- `delegation.completed` — notify parent tab.

## Serial LLM (D2)

All vLLM chat completions pass through `withLlmChatSlot` in plain stream and MCP tool loop.

## Chat UI (D3)

WebSocket `delegation.tab_requested` → `createDelegatedChatSession` (pre-seeds **user** bubble with `taskBrief`), `bindSessionDelegation`, **router activates child tab**, `loadMessages`, auto-stream assistant (`skipUserBubble`). `delegation.completed` while on child tab → **router activates parent tab** + toast. Banner + locked scopes on child tab.

## OWM session + agent scope

Dexie still uses a **child tab UUID** for messages. ECAN partitions via [`resolveBbOwmContext`](../apps/api/src/ecan/bb-owm-session-scope.ts):

- **`owmSessionId`** = `parentSessionId` (one ECAN session for the delegation tree)
- **`agentScope`** = `delegate.<delegationId>`

Host session todos, OWM mirror sync, ledger, checkpoints, and Neural projection for the child tab use that partition so the child’s checklist does not mix with the parent’s.

## ECAN templates (D4)

Catalog: `bb.program.delegate-parent.v1`, `bb.program.delegate-child.v1`. Child turns clamp scopes; HA uses child template audit.