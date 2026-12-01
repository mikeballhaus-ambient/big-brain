# NCP battery — automating quality judgment (adopter guide)

Normative scoring: [ECAN spec §7](../ecan/ecan-framework-specification-v1.1.md). Reference harness: [`docs/ncp-benchmark.md`](../docs/ncp-benchmark.md).

The reference app **does not** use an LLM-as-judge on the hot path (P4 remains deterministic). An **optional** post-turn judge may run when chat **audit risk** meets `BB_ECAN_LLM_JUDGE_MIN_RISK` — see [`ncp-llm-judge-gate.md`](ncp-llm-judge-gate.md). External reviewers still need a **repeatable** way to score **task success** and **grounding** when comparing arms **A / B / C / ECAN**. This note describes layers adopters can automate.

## Layer 1 — Deterministic oracles (what we ship)

Best for CI and for spec audits. Extend [`scripts/eval/ncp-chat-tasks.json`](../scripts/eval/ncp-chat-tasks.json) with typed assertions on the SSE `done` payload and side effects.

| Oracle type | Example | Big Brain hook |
|-------------|---------|----------------|
| **HTTP / protocol** | 400 on bad scope; stream ends with `done` | `chat/stream`, P4 pre-exec |
| **Manifest structure** | `compiler`, `promptProjection`, `ncpBenchArm` | `done.planeManifest` |
| **Assurance** | Spawn tool blocked; catalog in high-assurance | `eval:ecan`, `p4.toolCallsBlocked` |
| **Tool success** | `toolActivity[].ok === true` | `done.toolActivity` |
| **RAG grounding** | Hit count + keyword in snippet | `eval:rag`, `done.ragFootnote` |
| **OWM stability** | Checkpoint count increases | `GET /api/v1/ecan/sessions/:id/checkpoints` |
| **Non-empty render** | Assistant `content.length > 0` | `done.assistantMessage` |

**Task success (automated):** `pass = assertions.every(a => evaluate(done, a))`. No model required.

**Parity:** Run the **same task** under two arms; require the **same oracle pass** on both before computing NCP-E ε.

## Layer 2 — Golden outputs (string / regex)

Fixed prompts with **expected substrings** or regex on `assistantMessage.content` (e.g. Time MCP turn must match `/\d{4}-\d{2}-\d{2}/`).

| Pros | Cons |
|------|------|
| Fast, deterministic | Brittle across model / voice changes |

Use **loose** patterns (timezone name present, citation `[1]` present) and version golden files per model voice.

## Layer 3 — Structured tool oracles

For procedural (P2) tasks, judge **environment state**, not prose:

- Parse MCP `resultPreview` JSON; assert fields equal expected.
- SQLite MCP: require `SELECT` row count ≥ 1.
- Fetch MCP: status 200 and title substring.

Implement as small Node functions in `scripts/eval/oracles/` and reference them from task JSON:

```json
{
  "id": "time-tool-oracle",
  "oracle": "tool_result_matches",
  "params": { "toolNameContains": "time", "jsonPath": "timezone", "minLength": 3 }
}
```

(Reference repo: oracles are documentation + pattern; add modules as you add tasks.)

## Layer 4 — LLM-as-judge (off hot path, optional)

Spec §4: P4 is **not** LLM-as-judge. **Evaluation** may still call a **separate judge model** after the turn completes:

```text
Turn (ECAN) → done artifact → Judge prompt → { pass, score, rubric_notes }
```

| Practice | Detail |
|----------|--------|
| **Isolation** | Judge never runs tools; read-only on `done` + retrieved hits |
| **Rubric** | JSON schema: grounding (1–5), task_complete (bool), hallucination (bool) |
| **Reference tier** | Same judge scores baseline arm **A** and **ECAN** on identical tasks |
| **Reporting** | `task_success_judge = mean(pass)`; report with ε only if judge parity ≥ floor |

Sketch script: `scripts/eval-ncp-judge.mjs` (not in v1 CI) calling `openAiChatCompletion` with frozen rubric. Store results next to `eval:ncp` JSONL.

## Layer 5 — Human review (sampling)

For publish / paper:

- Export `data/eval/ncp-runs/*.json` with redacted prompts and manifests.
- Reviewer samples 5–10% with a spreadsheet rubric; disagreements tune Layer 3–4.

## Suggested battery layout for adopters

```text
eval/
  ncp-chat-tasks.json       # tasks + arms + assertion keys
  golden-questions.json     # P1 only (RAG)
  ecan-golden-scenarios.json # P4 / catalog only
  oracles/                  # optional typed judges
```

**CI recommendation**

1. Always: `eval:ecan`, `eval:ncp` (unit).
2. Nightly / release: `eval:ncp -- --live` + `eval:rag` with stack up.
3. Optional: `eval:ncp-judge` when judge model is pinned.

## Mapping to NCP dimensions (§7.1)

| Dimension | Automated layer |
|-----------|-----------------|
| Task success | L1 non-empty + L3 tool oracles; L4 judge optional |
| Grounding | `eval:rag` + L1 `ragFootnote` |
| Stability | L1 checkpoint API |
| Assurance | `eval:ecan` + manifest P4 counters |
| Efficiency | `planeManifest.ncpE`, `GET /api/v1/ecan/ncp/report` |

## Local configuration (Big Brain)

Users can tune outcomes without editing code:

- **Env** — `BB_ECAN_*` in Compose / dev API (defaults).
- **ECAN lab** — SQLite `ecan_lab_policy` via sidebar **ECAN lab → Configuration** or `PATCH /api/v1/ecan/lab`.
- **`GET /api/v1/ecan/effective`** — merged env + lab for scripts and reviewers.

See [`docs/local-ecan-testing.md`](../docs/local-ecan-testing.md).

## Reference endpoints for harnesses

| Endpoint | Use |
|----------|-----|
| `GET /api/v1/ecan/effective` | Resolved flags (env vs lab) |
| `GET /api/v1/ecan/lab` | Stored overrides + effective |
| `PATCH /api/v1/ecan/lab` | Local test toggles |
| `GET /api/v1/ecan/config` | Confirm `compactCompiler`, `ncpBenchmarkMode` before arm **B** live test |
| `GET /api/v1/ecan/ncp/report` | Aggregate ε inputs after a run |
| `POST /api/v1/chat/stream` + `ncpBenchArm` | Paired arm runs |

_Update when new oracles ship in `scripts/eval/`._