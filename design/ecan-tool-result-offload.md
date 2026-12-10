# ECAN tool result offload (OWM ledger + pointers)

**Status:** v1 shipped · v1.3 host digests (`offloadClass` + stateful `digest`).

## Product intent

For **small models** doing **multi-step work** (e.g. large file refactors), the agent should:

1. **See** that it already ran a tool (compact **pointer** in `role: tool` + optional OWM hint with `owmLedgerId`).
2. **Recall** the full changeset / MCP payload only when needed via **`memory_ledger_get`** (neural-memory MCP or API).
3. **Not** re-prefill prior **chat turns** on the next user message (OWM projection + checkpoints).

The in-turn **tool loop** sends **compact assistant `tool_calls`** (arguments → ledger pointer after each batch) **and compact tool result pointers** on every hop. Full argument JSON and MCP bodies are **never** inlined in ECAN `hybrid`/`pointer` modes when a session tab exists.

## Problem

MCP tool loops append full tool results to the LLM transcript (up to 12k chars each). Every subsequent round re-prefills **system + entire transcript**. OWM projection does not shrink this — it only replaces **cross-turn chat history**.

NCP-E and UI chips must reflect **all LLM prefills in the turn**, not only the first call, or savings from offload are invisible.

## Design

### Host-owned ledger (provenance `tool`)

On successful MCP `callTool`, when ECAN reference is on and offload mode is not `inline`:

1. `INSERT owm_ledger_events` with `eventType: tool_execution`
2. `payload`: `{ toolCallId, toolName, serverName, ok, byteLen, preview, fullText }` (full text capped for DB safety)
3. Model sees a **compact pointer** (short `actionHint`, not full body).

Pointer shape (role `tool` message content):

```json
{
  "owmLedgerId": "<uuid>",
  "tool": "<mcpToolName>",
  "ok": true,
  "byteLen": 1546,
  "actionHint": "<one line, ≤120 chars>",
  "recallTool": "memory_ledger_get",
  "offloadClass": "stateful | opaque",
  "digest": { "todos": [{ "id": "<full-uuid>", "title": "…", "status": "…" }] }
}
```

Full text and long preview live only in **`owm_ledger_events`**.

### Host digests (`offloadClass`) — v1.3

**Do not** require every MCP to implement minify. The **host** classifies tools and optionally attaches a **digest** when building the pointer:

| `offloadClass` | Meaning | In-band content |
|----------------|---------|-----------------|
| `opaque` | Blob / file / third-party JSON | Pointer + `actionHint` only |
| `stateful` | First-party session state (todos, ledger meta, delegation ids) | Pointer + **`digest`** with the next-hop keys (e.g. **full todo UUIDs**) |
| `inline` | Reserved (lab `toolResultOffload=inline` skips pointers) | Full body |

**v1.4 host ToolRegistry:** Big Brain registers every MCP tool with `buildDigest` + `digestSummary` ([`apps/api/src/ecan/tool-digests/`](../apps/api/src/ecan/tool-digests/), [`bb-ecan-runtime.ts`](../apps/api/src/ecan/bb-ecan-runtime.ts)). Offload uses `@ecan-framework/node` **`renderAndLedgerToolResult`** (ledger payload includes `digest` + `digestSummary`; pointer `actionHint` = summary). Lifetime pointer hints live in a process **tool pointer ring** for OWM Neural memory (not a last-8 window).

Models should mutate todos with **`digest.todos[].id`** (or Neural host checklist / `todo_list`); truncated 8-char prefixes are rejected (fail-closed mutate).

### Modes (`BB_ECAN_TOOL_RESULT_OFFLOAD` or lab `toolResultOffload`)

Prefer **ECAN lab → Configuration → Tool result offload** (no API restart). Env still applies when the lab field is unset.

| Mode | Behavior |
|------|----------|
| `inline` | Legacy: full tool text in transcript (cap 12k) |
| `pointer` | Always ledger + pointer (if ECAN session) |
| `hybrid` | **Default with ECAN** — same as `pointer` when `ecanSessionId` is set; use `inline` for A/B or non-ECAN |

### Recall

- `GET /api/v1/ecan/sessions/:sessionId/ledger/:eventId` — host returns parsed payload (scoped to session)
- Neural-memory MCP: `memory_ledger_get` → same API

Model pulls full body only when needed (extra round trip vs smaller default prefill).

### Chip / manifest tokens (v1.1)

Per turn:

| Field | Meaning |
|-------|---------|
| `estimatedPromptTokens` | **Sum** of char/4 prefill over **every** LLM call this turn (ECAN path, hybrid tool injection) |
| `counterfactualPromptTokens` | First-pass **full client history** + sum of prefills for tool rounds **as if** every tool message were full inline (no pointers) |

So multi-round todo turns show ECAN &lt; baseline when pointers win; OWM vs history remains in pass 1.

`planeManifest.toolRoundCount` unchanged. `ncpE.forwardPasses` still counts LLM rounds; `ncpE.estimatedPromptTokens` uses **cumulative** prefill sum.

### Assurance

- Full tool output remains in **host ledger** for audit/export even when the model only sees a pointer.
- HA: recall endpoints session-scoped; no cross-session reads.

### OWM projection hints (v1.4)

On each turn with `promptProjection=owm`, the API builds a Neural memory block from **host** session todos + lifetime ledger pointers with **`digestSummary`**. Uses `projectMessagesForOwm` (`agentInteractionType: chat`). See `@ecan-framework/core` (`owm-neural-memory-hints`) and [`owm-projection-hints.ts`](../apps/api/src/ecan/owm-projection-hints.ts).

### Assistant `tool_calls` offload (v1.2)

After tools in a batch finish, each prior assistant `function.arguments` string is stored in `owm_ledger_events` (`eventType: tool_call_request`) and replaced with a compact JSON pointer (`owmLedgerId`, `recallTool`, `actionHint`). Tool `id` and OpenAI function **name** are unchanged so `role: tool` pairing stays valid. Counterfactual / hypothetical transcripts still use full inline arguments for chip baseline.

`actionHint` is built per tool (e.g. `read path/foo.ts`, `wrote path (N lines)`, todo verbs) via `@ecan-framework/core` (`tool-action-hint`).

### Non-goals
- Client/Dexie replay of tool transcript
- Changing system/MCP catalog size (same on ECAN and baseline arms)

## References

- [`plans/ecan-p3-neural-memory.md`](../plans/ecan-p3-neural-memory.md)
- [`design/ecan-savings-ui.md`](ecan-savings-ui.md)
- [`docs/ncp-benchmark.md`](../docs/ncp-benchmark.md)