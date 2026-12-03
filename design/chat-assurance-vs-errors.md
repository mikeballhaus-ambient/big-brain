# Chat — assurance vs operational errors

**Status:** **Shipped** (API `errorClass` / `riskCode`; Chat warn vs error banners). Server compliance event log still optional.

Users and auditors need to tell **intentional P4 / assurance outcomes** from **broken product** (network, bad payload, LLM down). Today most chat failures use one red **`Message severity="error"`** ([`ChatView.vue`](../apps/web/src/views/ChatView.vue)), which reads like a bug even when the control worked correctly.

Normative behavior: ECAN spec §6 **Audit (pre-exec)** — drop on failure; no P2 side effects. That is **compliance**, not an application exception.

---

## Display model (target)

| Class | User mental model | PrimeVue severity | Title (example) | When to use |
|-------|-------------------|-------------------|-----------------|-------------|
| **`assurance_blocked`** | “Policy stopped this turn before it ran” | `warn` (or `secondary`) | **Assurance blocked this turn** | Deterministic P4 **pre-stream** deny: program template, catalog, scope |
| **`supervisor_hold`** | “A supervisor wants a human before more work” | `warn` | **Session paused — review** | Post-turn LLM judge / delegation judge **423** or pending hold rows |
| **`assurance_in_turn`** | “Model tried something; policy blocked the tool” | (no top banner) | Turn footer / tool activity | P4 during MCP loop (`tool_error`, `p4.toolCallsBlocked`) |
| **`operational_error`** | “Something failed; fix env or retry” | `error` | **Could not send** | Invalid JSON body, 5xx, network, LLM unreachable, unexpected exceptions |

**Do not** use `severity="error"` for **`assurance_blocked`** or **`supervisor_hold`** unless the same request also indicates infra failure (e.g. 502).

### Companion signals (already partial)

| Signal | Today | Fits class |
|--------|--------|------------|
| `ecanPreTurnAuditFailures` on tab (Dexie) | Bumps tab **audit risk** on any **400** | Should count **assurance_blocked** only — not `Invalid chat request` |
| Turn footer chips | Blocked tool count | `assurance_in_turn` |
| [`ChatSessionJudgeHoldBanner`](../apps/web/src/components/ChatSessionJudgeHoldBanner.vue) | `warn` | `supervisor_hold` |
| [`ChatDelegationJudgeHoldBanner`](../apps/web/src/components/ChatDelegationJudgeHoldBanner.vue) | `warn` | `supervisor_hold` |
| Red banner on failed send | All `error` events | Mixed — needs classification |

### API shape (recommended)

Extend `POST /api/v1/chat/stream` error JSON:

```json
{
  "error": "Too many MCP servers for template",
  "errorClass": "assurance_blocked",
  "riskCode": "program_template_fit"
}
```

`423` already includes `riskCode` (`delegation_judge_hold` | `session_judge_hold`) but the web client **does not branch** on it — it still surfaces a generic error event.

Optional: `GET /api/v1/sessions/:id/compliance-events` for pre-exec denies (server audit trail) — not shipped; see manual walkthrough §6a.

---

## Inventory: chat paths vs display class

### Pre-stream (`POST /chat/stream`, no SSE)

| HTTP | Typical `error` text (prefix / exact) | Class | Notes |
|------|----------------------------------------|-------|--------|
| 400 | `Invalid chat request` | `operational_error` | Malformed body |
| 400 | `Invalid NCP bench arm` / bench assert | `operational_error` | Config |
| **423** | `Execution paused: … delegation … human_review` | **`supervisor_hold`** | Send blocked while delegation judge pending |
| **423** | `Execution paused: … post-turn LLM judge …` | **`supervisor_hold`** | Prefer judge banner; suppress duplicate red error |
| 400 | `RAG scope rejected by P4` / dataset not in scope | **`assurance_blocked`** | ECAN RAG allowlist |
| 400 | `No signed MCP competencies for this turn` | **`assurance_blocked`** | HA tools on but every MCP stripped (unsigned) |
| 400 | `Dataset … not in signed competence catalog` | **`assurance_blocked`** | HA retrieve |
| 400 | `No signed program template for …` | **`assurance_blocked`** | Catalog gap |
| 400 | `Template disallows tools` / `retrieve` | **`assurance_blocked`** | Template fit (lab pin or inference) |
| 400 | `Too many MCP servers for template` | **`assurance_blocked`** | Template fit |
| 400 | `Too many retrieve datasets for template` | **`assurance_blocked`** | Template fit |
| 400 | `Memory read key …` / `Memory write key …` | **`assurance_blocked`** | OWM ⊆ template |
| 400 | `Program intent … does not match template` | **`assurance_blocked`** | Template fit |
| 400 | `MCP server … not in template allowlist` | **`assurance_blocked`** | Template fit |
| 400 | `MCP server … not allowed this turn` | **`assurance_blocked`** | Scope vs compiled program |
| 400 | `Dataset … not in agent scope` | **`assurance_blocked`** | Scope |
| 400 | `CompetenceProgram schema validation failed` | **`assurance_blocked`** or operational | Usually compile bug — treat as assurance in HA demos |

Manual walks: [`docs/manual-walkthrough-scenarios.md`](../docs/manual-walkthrough-scenarios.md) §6a–6b.

### Silent assurance (no banner today)

| Behavior | Class | Risk |
|----------|-------|------|
| HA **strips unsigned MCPs** from turn (log warn only) | `assurance_in_turn` (implicit) | User may not know tools were dropped until “no tool calls” or signed-MCP 400 |

Consider a **non-blocking** info toast when `rejected.length > 0`: “High-assurance removed N unsigned tools from this turn.”

### In-stream (SSE)

| Event | Typical message | Class |
|-------|-----------------|-------|
| `tool_error` | `This tool call was blocked by the app's security policy.` / zero-spawn reason | **`assurance_in_turn`** |
| `tool_error` | `Unknown tool: …` | **`assurance_in_turn`** or operational if routing bug |
| `error` (mid-stream) | LLM / MCP failures | Usually **`operational_error`** |

Plane manifest **`p4.toolCallsBlocked`** and spawn flags are the durable compliance record for these.

### Post-stream (turn completed)

| Mechanism | Class |
|-----------|-------|
| LLM judge `deny` / `human_review` | **`supervisor_hold`** (escalation; reply already streamed) |
| Session 423 on **next** send | **`supervisor_hold`** — should align copy with judge banners |

### Related (not chat stream)

| API / UX | Class |
|----------|-------|
| Delegation brief gate (policy / judge before tab) | **`assurance_blocked`** or **`supervisor_hold`** on MCP result |
| ECAN lab save/load failures | **`operational_error`** |
| Session todos `GET` failure | **`operational_error`** |

---

## Scenarios to cover in manual + automated tests

| # | Scenario | Expected class | Walkthrough |
|---|----------|----------------|-------------|
| 1 | Full tab + HA + todos (happy path) | (none) | §1, §6a positive |
| 2 | Template MCP cap / memory keys | `assurance_blocked` | §6a, §6b |
| 3 | Lab pin **Answer with RAG** + tools | `assurance_blocked` | §6a negative |
| 4 | Lab pin **Delegate child** on parent + todos | `assurance_blocked` | §6b negative |
| 5 | Unsigned dataset retrieve in HA | `assurance_blocked` | §6 |
| 6 | Tools on, all MCPs unsigned / stripped | `assurance_blocked` | §6 |
| 7 | Post-turn judge hold + send again | `supervisor_hold` | §2 + judge docs |
| 8 | Rogue spawn tool name in stream | `assurance_in_turn` | §4 / `eval:ecan` |
| 9 | LLM down / 502 | `operational_error` | verification runbook |

CI: `npm run eval:ecan` for template/memory oracles; extend with structured `errorClass` once API ships.

---

## Implementation order (suggested)

1. API: `errorClass` + stable `riskCode` on pre-stream JSON; classify each early `return` in [`chat.ts`](../apps/api/src/routes/chat.ts).
2. Web: map `errorClass` → banner component; **423** → no red banner if hold UI visible.
3. Web: only `recordSessionPreTurnAuditFailure` when `errorClass === "assurance_blocked"`.
4. Optional: last-assurance-deny on session (Dexie) for tooltip on tab risk chip (`design/ecan-savings-ui.md` v1.1 open item).
5. Optional: server compliance event log for export.

---

## References

- [`design/ecan-savings-ui.md`](ecan-savings-ui.md) — tab risk + pre-turn 400 counter
- [`design/ncp-llm-judge-gate.md`](ncp-llm-judge-gate.md) — post-turn vs HTTP deny
- [`design/agent-supervisor-hold-pattern.md`](agent-supervisor-hold-pattern.md) — 423 holds
- [`docs/manual-walkthrough-scenarios.md`](../docs/manual-walkthrough-scenarios.md) §6a–6b