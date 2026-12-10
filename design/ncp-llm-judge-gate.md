# Optional LLM judge (audit-risk gated)

**Not P4.** Deterministic audit stays on the hot path. An optional **second LLM completion** runs **after** the user already received the assistant reply.

## Separate agent call?

Yes. `scheduleOptionalLlmJudge` in `apps/api/src/ecan/ncp-llm-judge.ts` invokes `openAiChatCompletion` with a dedicated system prompt and a JSON **user** payload built from:

- Deterministic **audit risk band** (`computeTurnAuditRiskBand` on the plane manifest)
- P4 / OWM manifest facts (spawn blocks, commit blocked, episodic projection, RAG hits, bench arm)
- An excerpt of the **public** assistant text (not hidden chain-of-thought)

It does **not** share the chat agent’s tool loop and does **not** re-run P4.

## Verdicts: allow | deny | human_review

The judge must return JSON (parsed by `parseLlmJudgeResponse` in `@ecan-framework/core`):

| Verdict | Meaning |
|---------|---------|
| `allow` | Acceptable to continue; instrumentation only |
| `deny` | Clear policy/grounding failure (metrics + ledger) |
| `human_review` | Ambiguous or high-stakes; human should inspect the thread |

Plus `grounded`: `yes` | `no` | `unclear` and a short `rationale`.

**Important:** Verdicts do **not** revoke, edit, or block the reply that was already streamed. Escalation is for **NCP quality scoring**, reports, and future UX (e.g. banner on `deny` / `human_review`). Unparsable judge output defaults to `human_review`.

## Gate

| Env | Meaning |
|-----|---------|
| `BB_ECAN_LLM_JUDGE_MIN_RISK=off` | Default — no judge |
| `medium` | Run when turn audit band is **medium** or **high** |
| `high` | Run only on **high** band |

Bands come from `ecan-chat-indicators` in [`@ecan-framework/core`](https://github.com/mikeballhaus-ambient/ecan-framework/tree/main/packages/ecan-core).

## What we do with the response

1. **SQLite** `ecan_llm_judge_reviews` via `recordLlmJudgeReview`
2. **OWM ledger** event `llm_judge_review` (or `llm_judge_error` on failure)
3. **Next-turn plane manifest** `llmJudgePriorTurn` (prior completed review, async)
4. **`GET /api/v1/ecan/ncp/report`** — `llmJudge` aggregate + recent rows when `sessionId` is set

## Delegation kill switch (sync, hot path)

When `BB_ECAN_LLM_JUDGE_MIN_RISK` is not `off` and `BB_ECAN_LLM_JUDGE_DELEGATION_GATE` is on (default), **`POST /api/v1/sessions/delegations`** (tool `delegation_request_tab`) runs a **synchronous** judge on `title` + `taskBrief` after deterministic sub-agent policy passes:

| Verdict | Behavior |
|---------|----------|
| `allow` | Create delegation + `delegation.tab_requested` as today |
| `deny` | **403** — no child tab; tool sees error; row stored as `denied` |
| `human_review` | **202** + hold row; WS `delegation.judge_hold`; **chat paused** (423) on parent until user **Allow** / **Deny** in Chat UI |

Approve: `POST .../holds/:id/approve` → creates delegation. Reject: `POST .../holds/:id/reject`.

Env: `BB_ECAN_LLM_JUDGE_DELEGATION_GATE=0` turns off sync delegation judge while leaving post-turn judge optional.

## Post-turn session hold (supervisor pattern)

When `BB_ECAN_LLM_JUDGE_SESSION_GATE` is on (default) and the post-turn verdict is **`deny`** or **`human_review`**:

1. Row in `session_judge_holds` (`pending`)
2. WS `session.judge_hold`
3. **`checkSessionExecutionBlocked`** returns 423 on the next chat request (same helper as delegation holds)

The reply already shown is not rewritten; execution of **further steps** waits until the operator calls  
`POST /api/v1/ecan/sessions/:sessionId/judge-holds/:holdId/continue`.

See [`agent-supervisor-hold-pattern.md`](agent-supervisor-hold-pattern.md) for mapping to long-running workers.

## Post-turn judge timing

- Fires **after** chat `done` SSE (fire-and-forget `void (async () => …)`).
- Does not delay tokens on the turn under review; may block **subsequent** requests once the async verdict lands (race: one message may slip through if sent before judge completes).

## Code

- `apps/api/src/ecan/ncp-llm-judge.ts`
- `apps/api/src/ecan/llm-judge-store.ts`
- `@ecan-framework/core` — `ncp-llm-judge-gate`, `ncp-llm-judge`

See [`ncp-quality-judging.md`](ncp-quality-judging.md) layer 4.