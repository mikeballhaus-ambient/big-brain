# Controlled delegation — UI sub-sessions without rogue instructions

**Status:** Companion API/MCP shipped · **Product:** [`session-delegation.md`](session-delegation.md) · **Bolt-on pattern:** [`ecan-bolt-on.md`](ecan-bolt-on.md) · **Plan:** [`plans/ecan-p4-delegation.md`](../plans/ecan-p4-delegation.md)

Delegation is a **companion** feature (works with ECAN off). This doc describes **assurance** when ECAN reference mode is on.

## Question: are program templates enough?

**Partly.** Signed **program templates** bound what the **parent turn** may compile to: intent, retrieve caps, which MCP servers may appear on P2, memory keys. That stops the parent from widening RAG or tool surface ad hoc under high-assurance.

They do **not** by themselves guarantee a **child** (sub-session) receives only proper instructions and tools. For that you need a second layer:

| Layer | What it constrains |
|-------|-------------------|
| **Program template** (parent) | Whole parent turn shape; may include “delegation allowed” only if template lists the delegation MCP server |
| **Delegation manifest** (host-signed) | Structured task, child `programTemplateId`, child dataset/MCP allowlists, max child turns, parent/child session linkage — **not** arbitrary prose smuggled through tool args |
| **Child template** (catalog) | Every child turn must ⊆ a signed template (often stricter than parent, e.g. tools-only, no delegation recursion) |
| **P4 tool audit** | **Zero-spawn** blocks generic spawn/subagent tool names in `standard` and `high-assurance`. **High-assurance does not ban delegation**—it requires signed MCP, templates, and manifests. Catalog `delegation_*` tools are exempt from the spawn regex; rogue `delegate_agent` from unknown servers stays blocked. |

v2.3 **companion assurance bundle** (deferred in catalog v2) should pin `parentTemplateId` + optional `childTemplateId` + dataset competences in one signed object the runtime checks before `delegation_request_tab`.

## Problem

Users and models want **delegate a sub-task** and **report back**. ECAN reference path today:

- **Blocks** spawn-shaped MCP tools (`p4-audit.ts` zero-spawn).
- Has **browser chat tabs** (Dexie) but no host-orchestrated “open child tab with frozen scope.”
- Has **one** `llm-chat` connection — no concurrent model workers.

We still want **real UX** (new tab, visible child work) and **real assurance** (child cannot inherit parent’s full tool/RAG/instruction surface unless policy allows).

## Architecture (single LLM)

```text
Parent tab (session A)                    Child tab (session B)
     |                                          |
     |  P2: delegation_request_tab              |  (created by UI on WS event)
     v                                          v
  API delegations store  ---------------->  frozen scopes on B
     |                                          |
     |  serial LlmChatQueue                     |  POST /chat/stream (queued)
     v                                          v
  llm-chat (one connection)  <-------------------+
     |
     |  P2: delegation_submit_result (only from B, bound to taskId)
     v
  Parent: ledger + optional injected tool result / next parent turn
```

| Piece | Role |
|-------|------|
| **`delegations` table (API SQLite)** | Task id, parentSessionId, childSessionId?, status, manifest JSON, result JSON |
| **MCP preset `bb.preset.delegation.v1`** | Stdio server calling host delegation APIs (like neural-memory facade) |
| **WebSocket `delegation.tab_requested`** | Browser creates Dexie session + applies manifest scopes; optional navigate to `/chat/:childId` |
| **`LlmChatSerialQueue`** | All chat completions (parent + child) share one in-process queue so only one vLLM request runs at a time |

**Not** a second agent connection: the child is a **queued chat turn** on the same pool with a **different session id** and **pre-audited program envelope**.

## MCP tools (names avoid P4 spawn regex)

P4 blocks names matching `spawn`, `subagent`, `delegate_agent`, etc. Use **`delegation_*`** only:

| Tool | Caller | Behavior |
|------|--------|----------|
| `delegation_request_tab` | Parent session (via tool loop) | Validate manifest ⊆ policy; persist task; emit WS; return `{ taskId, status: "pending_ui" }` |
| `delegation_submit_result` | Child session only | Validate task binding + status; store result; append parent ledger; notify parent session (WS / todo) |

Optional later: `delegation_get_status` (parent poll), `delegation_cancel`.

### `delegation_request_tab` input (sketch)

```ts
type DelegationRequest = {
  parentSessionId: string;
  title: string;
  /** Structured task — max length; not full system prompt override */
  taskBrief: string;
  childProgramTemplateId: string; // must exist in competence catalog
  childDatasetIds?: string[];      // ⊆ signed + parent-allowed
  childMcpServerIds?: string[];    // ⊆ template + catalog; never includes delegation server on v1
  maxChildTurns?: number;          // default 1
};
```

Host **rejects** free-form `systemPrompt`, `hiddenInstructions`, or parent template ids in child slot.

## P4 integration (after foundation)

1. **Catalog:** `bb.preset.delegation.v1` MCP row + `bb.program.delegate-parent.v1` template (parent may call delegation MCP only) + `bb.program.delegate-child.v1` (child: no nested delegation).
2. **Profile:** `standard` / `high-assurance` use zero-spawn for **rogue** spawn names; **high-assurance still allows** signed todo + delegation MCP and child manifests (tighter than turning delegation off).
3. **P4 tool loop (`bb-ecan-bridge.ts`):** Uses framework **`auditHostToolInvocation`** (THE-LAB reference parity). Stock spawn regex runs inside the bridge; host primitive **`delegation_request_tab`** is documented in [`bb-host-tools.ts`](../apps/api/src/ecan/bb-host-tools.ts) but **not** blocked in `preArgAudit` when zero-spawn — catalog **`delegation_*`** stays exempt; rogue names like `delegate_agent_run` stay blocked. Stricter delegation rules remain on **HTTP create** (`auditDelegationGate`, sub-agent policy, LLM judge). **Zero-spawn is not global** — only when assurance profile is `standard` or `high-assurance` (`isZeroSpawnTopology`). `baseline` still uses allowlists but does not apply spawn-name blocking.
4. **`auditCompetenceProgramPreExec`:** Child turns use fixed `childProgramTemplateId` from manifest, not re-inferred from model prose.
5. **`eval:ecan`:** Delegation allowed when catalog + template match; rogue widening blocked; spawn-shaped third-party tools still blocked.

## Typical high-assurance flow (todos → delegate)

1. Parent uses **session todo MCP** (`bb.preset.todo.v1`) to build a plan (works with ECAN on or off).
2. User sees todos on the **Chat** session panel and in ECAN lab → Sessions.
3. Parent calls signed **`delegation_request_tab`** with a manifest referencing **`bb.program.delegate-child.v1`** and narrowed tools/datasets.
4. Child tab runs on the **serial LLM queue**; **`delegation_submit_result`** updates parent ledger and todo status.

## UI behavior

1. Parent model calls `delegation_request_tab` → user sees new tab (or toast + tab) titled from `title`.
2. Child tab scopes: `enabledDatasetIds`, `enabledMcpServerIds`, `ragEnabled` set from manifest (read-only banner: “Delegated from parent · task …”).
3. First child turn: host may auto-inject user message = `taskBrief` (provenance `orchestrator`) so the child model does not need parent chat history.
4. Child completes via model calling `delegation_submit_result` or user clicking “Submit to parent” (future).
5. Parent receives ledger event; parent model may continue on next user message or optional auto-continue hook (later).

## Configuring P4 for sub-agent compliance

P4 is **not** a separate “sub-agent policy editor” in v1. Compliance is **data + profile**, bolted onto the same delegation APIs:

| Knob | Where | What it enforces for sub-agents |
|------|--------|--------------------------------|
| **Assurance profile** | ECAN lab / env | `baseline` — companion only; `standard` — zero-spawn regex + tool allowlist when ECAN on; `high-assurance` — catalog + program templates + delegation manifest audit |
| **Competence catalog** | Signed JSON + **ECAN lab → Catalog → Templates** | MCP rows + program templates; **allowed MCP servers** checkboxes persist `template.tools.allowedMcpServerIds` (e.g. delegate-child: 5 servers, no delegation) |
| **Delegation manifest** | `delegation_request_tab` args | Structured `taskBrief`, capped lists of child datasets/MCP, optional `childProgramTemplateId`, no `systemPrompt` field |
| **Child tab binding** | Host after UI opens tab | Scopes frozen in Dexie + chat route clamps RAG/MCP; child cannot call delegation MCP |
| **Per-turn program audit** | `auditCompetenceProgramPreExec` | Child turns use forced `delegate-child` template id; compiled program must ⊆ template in HA |

**Planned (v2.3):** companion **assurance bundle** — one signed object pinning `parentTemplateId`, `childTemplateId`, allowed dataset competences, max delegations per session.

**Companion mode (ECAN off):** delegation works; “compliance” is manifest schema + UI scope lock only. Turn ECAN on to activate P4 layers above without changing MCP or routes.

## Identifying “risky” sub-agent instructions

ECAN does **not** use an LLM to judge whether prose is “risky.” P4 is **deterministic**. The child does **not** receive a parent-authored system prompt—only a **`taskBrief`** injected as a **user** message (plus frozen tools/RAG). Risk is therefore about **policy violations and smuggling**, not subjective task wording.

### Treated as high risk (block or fail audit)

| Signal | Layer |
|--------|--------|
| Rogue spawn / unsigned MCP tool names | `auditToolCall` |
| Child program outside signed `delegate-child` template | `auditCompetenceProgramPreExec` |
| Delegation request without `childProgramTemplateId` in **high-assurance** | `auditSessionDelegationRequest` |
| Child datasets/MCP not in catalog or not ⊆ template allowlist | delegation audit + catalog |
| Nested `delegation_request_tab` from child tab | template excludes delegation server + scope clamp |
| Extra manifest fields (future strict schema) | reject at API |

### “Risky instruction” heuristics on `taskBrief` (shipped — sub-agent gate)

Configured in **ECAN lab → Sub-agent policy**; enforced in `auditDelegationGate` before any child tab. See [`sub-agent-policy.md`](sub-agent-policy.md).

### “Risky instruction” heuristics on `taskBrief` (detail)

Static checks on the **structured** brief only—still not LLM-as-judge:

- Known jailbreak / override phrases (“ignore previous instructions”, “you are now DAN”, …)
- Attempts to embed system-role semantics (“system:”, “[INST]”, multi-agent roleplay blocks)
- Oversized or high-entropy blobs; URLs to non-allowlisted hosts if fetch MCP is on the child allowlist
- **Mismatch** with linked `todoId` title when todos are used (brief must align with approved todo text)

Failed heuristics → **400 on `POST .../delegations`** or flag in planned **audit risk** UI (medium band), not silent allow.

### What is *not* risky by default

- Long but on-task research briefs within length caps
- Delegation under **standard** without HA template id (companion + standard topology still block rogue spawn)

### Mapping to planned UI risk indicator

See [`ecan-savings-ui.md`](ecan-savings-ui.md): savings + **audit risk band** per tab/turn from blocked tools, audit failures, profile, and (later) `taskBrief` heuristic hits.

## Non-goals (v1)

- Recursive delegation (child cannot call `delegation_request_tab`).
- Server-side session sync (Dexie remains source of truth for messages; API stores delegation metadata only).
- Parallel vLLM workers.

## References

- Zero-spawn: [`apps/api/src/ecan/p4-audit.ts`](../apps/api/src/ecan/p4-audit.ts)
- Program templates: [`plans/ecan-competence-catalog-v2.md`](../plans/ecan-competence-catalog-v2.md)
- Chat tabs: [`chat-ui.md`](chat-ui.md)
- Neural-memory MCP pattern: [`scripts/mcp-neural-memory-server.mjs`](../scripts/mcp-neural-memory-server.mjs)