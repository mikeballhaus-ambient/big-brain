# NCP benchmark — parity and NCP-E (reference app)

Normative: [ECAN spec §7](../design/ecan/ecan-framework-specification-v1.1.md) (NCP / NCP-E).

This document defines how **Big Brain** measures **quality parity** and **efficiency** for external reviewers. It is part of the reference implementation contract.

## Benchmark arms (`ncpBenchArm`)

Only accepted when the API runs with `BB_NCP_BENCHMARK_MODE=1` (default **off** for production). Sent on `POST /api/v1/chat/stream` as `ncpBenchArm`.

| Arm | ECAN | Compiler | Prompt projection | Purpose (§7.3 ablation) |
|-----|------|----------|-------------------|---------------------------|
| **`a`** | Off | — | Full client history | **Baseline** — pre-ECAN chat path (no P4, no OWM commit, no manifest) |
| **`b`** | On | Orchestrator only (`BB_COMPACT_COMPILER` ignored) | **OWM** | CCP+OWM without P0 compile pass |
| **`c`** | On | Per env | **Full client history** | **Naive prefill** — same gates/OWM commit as ECAN, but no OWM prompt projection |
| **`ecan`** | On | Per env (`BB_COMPACT_COMPILER`) | **OWM** | **Reference** — production-shaped ECAN turn |

Production traffic omits `ncpBenchArm`; behavior matches **`ecan`** when `BB_ECAN_REFERENCE=1`.

### OWM prompt projection

Implemented in [`ncp-prompt-projection.ts`](../apps/api/src/ecan/ncp-prompt-projection.ts):

- **`owm`**: System prompt + one user block = serialized checkpoints + current user message (replaces long transcript). Per checkpoint, memory body is `min(tightened episodic, assistant public text)`; turn 1 with no checkpoints sends only the current user (no empty-history wrapper).
- **`full_history`**: All client `messages` passed through (cumulative prefill baseline).

`planeManifest` records `promptProjection`, `promptMessageCount`, and `ncpBenchArm` on the `done` event.

## Quality parity

On a **fixed task battery** ([`scripts/eval/ncp-chat-tasks.json`](../scripts/eval/ncp-chat-tasks.json)):

1. **Task success** — deterministic assertions (P4, catalog, compile) via `npm run eval:ecan`; live chat arms must return non-empty assistant text when `--live` is used.
2. **Parity** — For paired arms (e.g. **c** vs **ecan** on the same messages), both arms must pass the same functional bar. Parity ratio = `success_ecan / success_baseline` (report ≥ 0.95 on the battery before claiming efficiency).
3. **Assurance** — ECAN arms must still enforce P4 on spawn/orchestration tools; arm **a** does not emit a manifest (no claim of guardrails on that path).

No LLM-as-judge in the v1 **CI** battery; grounding uses RAG eval (`eval:rag`) separately. How to add deterministic oracles, tool checks, and **optional** off-path judge models: [`design/ncp-quality-judging.md`](../design/ncp-quality-judging.md).

### Live task: arm **B** (orchestrator compile)

With **`BB_COMPACT_COMPILER=1` on the API** (and `BB_NCP_BENCHMARK_MODE=1`), `eval:ncp -- --live` runs **`arm-b-orchestrator-compile`**: arm **B** must show `competenceProgram.compiler === "orchestrator"` and `promptProjection === "owm"` even when the reference arm may use **P0** compile. Confirm flags via `GET /api/v1/ecan/config`.

## NCP-E (efficiency)

Per turn, `planeManifest.ncpE`:

- `estimatedPromptTokens` — char/4 heuristic, **summed over every LLM prefill in the turn** (tool loops included); tool bodies may be OWM ledger pointers when `BB_ECAN_TOOL_RESULT_OFFLOAD=hybrid`
- `forwardPasses` — 1 + (P0 compile if any) + tool rounds
- `energyProxy` — `promptTokens × forwardPasses + outputTokens × forwardPasses`

Optional `planeManifest.ncpESlices` (when counterfactual + shared floor are known):

| Field | Meaning |
|-------|---------|
| `sharedFloorPromptTokens` | System + tool-schema estimate common to companion prefill |
| `variableSliceActualTokens` / `variableSliceBaselineTokens` | `max(0, T − floor)` for ECAN vs full-history counterfactual |
| `grossEpsilon` | `1 − T_ECAN / T_baseline` (end-to-end product prefill) |
| `variableSliceEpsilon` | Same on the variable slice only (history/OWM + tool bodies) |

**Default efficiency path:** orchestrator compile (no P0 LLM). Arm **B** forces this; do not turn on `BB_COMPACT_COMPILER` when measuring ε unless that option is the subject of the run.

**ε (proxy)** on a paired task where both arms pass:

```text
ε_gross = 1 − (mean(T_in_ecan) / mean(T_in_baseline))
ε_variable = 1 − (mean(variable_ecan) / mean(variable_baseline))
```

Report **ε together with quality parity** (spec §7.2). Example line from `eval:ncp`:

```text
ε_proxy ≈ 0.12 @ multiturn (ecan vs arm c), both arms OK
```

Wall/GPU energy is not required for the reference battery; adopters may add `E` from hardware telemetry later. Expectancy by workload: [`ecan-mapping.md`](ecan-mapping.md).

## How to run

```bash
# Unit checks (no LLM) — always run in CI-capable dev container
npm run eval:ncp

# Live chat (needs API + llm-chat)
export BB_NCP_BENCHMARK_MODE=1
npm run dev   # separate terminal
npm run eval:ncp -- --live
```

Also: `npm run eval:ecan` (P4/catalog/compile goldens), `npm run eval:rag` (P1 grounding).

## Reviewer checklist (spec ↔ code)

| Spec | Reference app |
|------|----------------|
| §6 CCP phases | `planeManifest.ccpPhases` + chat route order |
| §7.1 NCP dimensions | Task JSON + assurance metrics in eval |
| §7.2 NCP-E + quality | `ncpE` + `eval:ncp` joint report |
| §7.3 Ablations | Arms **a**, **b**, **c**, **ecan** |
| §5.6 OWM / provenance | Checkpoints + `provenanceByField` |
| §4.4 P4 | `p4-audit`, tool loop callback |
| §8.1 Reference impl | This repo; Repository URL when public |
| Quality judging (adopters) | [`design/ncp-quality-judging.md`](../design/ncp-quality-judging.md) |

Gaps and intentional limits: [`ecan-mapping.md`](ecan-mapping.md).