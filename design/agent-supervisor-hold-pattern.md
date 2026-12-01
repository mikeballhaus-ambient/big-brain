# Agent supervisor hold pattern (reference)

Big Brain implements a **two-layer** pattern adopters can copy for **long-running server agents** where work is mostly instructions and tool steps—not a chatty UI.

## Layers

| Layer | When | Blocks next step? |
|-------|------|-------------------|
| **P4 / policy** | Before tools run (deterministic) | Yes — immediate 400/block |
| **Sync delegation judge** | `delegation_request_tab` after policy | `deny` / `human_review` |
| **Post-turn judge** | After step output is emitted | When session gate on: `deny` + `human_review` → **423** on next request |
| **Operator continue** | Human UI or API | Clears hold; ledger `session_judge_continue` |

P4 stays the safety floor. The LLM judge is an optional **supervisor** that can pause the **session/work id** until a human or policy ack.

## Mapping to non-chat agents

Replace `POST /api/v1/chat/stream` with your **worker tick** endpoint:

1. Worker completes step `N` → emit artifact (like SSE `done`).
2. Async or sync supervisor returns `allow` | `deny` | `human_review`.
3. On `deny` / `human_review`, set `session_judge_holds.status = pending` for `(worker_id, step_index)`.
4. Scheduler polls `checkSessionExecutionBlocked(worker_id)` before step `N+1`.
5. Operator calls `.../judge-holds/:id/continue` or reject path in your control plane.

Same SQLite/ledger shapes; swap Chat banner for Grafana / ops queue.

## Env (reference app)

| Variable | Default | Role |
|----------|---------|------|
| `BB_ECAN_LLM_JUDGE_MIN_RISK` | `off` | Master judge switch |
| `BB_ECAN_LLM_JUDGE_DELEGATION_GATE` | `1` | Sync judge on sub-agent brief |
| `BB_ECAN_LLM_JUDGE_SESSION_GATE` | `1` | Post-turn deny/human_review pauses session |

## Code

- `apps/api/src/ecan/session-execution-gate.ts` — `checkSessionExecutionBlocked`
- `apps/api/src/ecan/session-judge-hold-store.ts`
- `apps/api/src/ecan/ncp-llm-judge.ts` — creates hold after async review
- [`ncp-llm-judge-gate.md`](ncp-llm-judge-gate.md)