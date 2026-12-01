# Sub-agent policy (engineer controls)

**Status:** Shipped (delegation gate + ECAN lab config)

## What engineers configure

Sub-agents = **delegated chat tabs** via `delegation_request_tab`. Policy lives in **SQLite** table **`ecan_lab_policy`** (row `settings_json` includes `subAgentPolicy` and other ECAN lab fields). On first API boot, **`data/ecan-lab.json`** is imported once if the row is missing (legacy seed only). **Companion API always applies the gate** before a child tab is created (WS event), whether ECAN reference is on or off.

| Control | Field | Effect |
|---------|--------|--------|
| Master gate | `gateEnabled` | If true, run brief + quota + template checks |
| Brief scan | `briefGateLevel` | `off` \| `standard` \| `strict` — static patterns on `taskBrief` |
| Child template | `requireChildProgramTemplate` | Force catalog child template (HA also forces via profile) |
| Template allowlist | `allowedChildTemplateIds` | e.g. only `bb.program.delegate-child.v1` |
| Default template | `defaultChildProgramTemplateId` | Injected when required but omitted |
| Turn cap | `maxChildTurnsCap` | Reject request if higher; **`0` = no policy cap** |
| Parent quota | `maxActiveDelegationsPerParent` | Cap simultaneous pending/active delegations; **`0` = unlimited** |
| Todo linkage | `requireTodoTitleMatch` | Brief must contain todo title when `todoId` set |
| Custom regex | `blockedBriefPatterns` | Extra patterns — **ECAN lab → Configuration → Sub-agent** (one regex per line; invalid regex skipped) |

**High-assurance overlay:** When ECAN reference + HA, profile merger turns on `requireChildProgramTemplate` and defaults allowlist to delegate-child unless you specify otherwise.

## Configure in the UI

**ECAN lab → Configure** → **Sub-agent policy** card → PATCH `/api/v1/ecan/lab` with `{ subAgentPolicy: { ... } }`.

## Read effective policy

`GET /api/v1/sessions/delegations/policy` — no ECAN toggle required (companion).

## Gate pipeline (`POST /sessions/delegations`)

1. Schema validation  
2. **`auditDelegationGate`** — brief heuristics, quotas, template allowlist, todo match  
3. **`auditSessionDelegationRequest`** — catalog / HA dataset+MCP rules  
4. Persist + `delegation.tab_requested` WebSocket  

Failed gate → **400** with `riskCode` (for future audit-risk UI).

## What is “risky”

Deterministic only — see [`ecan-delegation-mcp.md`](ecan-delegation-mcp.md). Brief gate catches instruction-smuggling **phrases** in `taskBrief`, not subjective task difficulty.

## References

- [`session-delegation.md`](session-delegation.md)
- [`ecan-bolt-on.md`](ecan-bolt-on.md)