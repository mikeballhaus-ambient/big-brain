# ECAN chat indicators — savings + audit risk (planned)

**Status:** **v1 shipped** in Chat — paired tags on assistant bubbles + dual micro-label on session tabs; companion turns always receive a lightweight `planeManifest` with counterfactual prompt tokens.

## Goal

Surface **two** ECAN stories in everyday chat—visible together, **whether or not ECAN reference mode is on**:

1. **Efficiency** — estimated token / energy savings vs a full-history baseline (NCP-E).
2. **Assurance** — **audit risk level** for the session and each turn (spawn blocks, unsigned tools, template mismatches, delegation scope).

Users should see at a glance: *“this tab is cheaper”* and *“this tab is lower risk”* (or where risk rose).

## Proposed surfaces (paired)

| Surface | Savings indicator | Audit risk indicator |
|---------|-------------------|----------------------|
| **Above chat input** | — (removed v1.1) | — |
| **Session tab strip** | Optional micro-label (rolled-up totals) | — |
| **Assistant turn footer** | **ECAN** ~N tok and **BASELINE** ~M tok — **running session totals** through this message (sum of actual prefill per turn, not this message size alone) | Risk chip for **this turn** |

**Layout:** Each assistant message shows cumulative savings + risk in the turn footer; later bubbles show larger running totals.

## Audit risk level (sketch)

Derived from deterministic data only (no LLM judge on hot path):

| Signal | Weight |
|--------|--------|
| P4 tool calls blocked (spawn, allowlist, catalog) | High |
| High-assurance program / delegation audit failure (400) | High |
| Plane manifest `p4.assuranceProfile` + `spawnPrimitivesBlocked` | Medium |
| Delegation child with locked scopes | Low (bounded risk) |
| Baseline / no ECAN | Neutral band — show “not audited” or “companion only” |

Aggregate to a small enum for UI: `companion` | `low` | `medium` | `high` (colors accessible, not alarmist).

When ECAN reference is **off**, risk indicator still appears (e.g. **companion** / “no P4 this turn”) so the slot is always present next to savings.

## Data sources (existing)

- **Savings:** `planeManifest.estimatedPromptTokens`, `counterfactualPromptTokens`, `ncpE`, `ncpBenchArm`; API `ecan_turn_metrics` for lab reports.
- **Risk:** `planeManifest.p4`, `owmCommit`, `planesActive`; chat **400** audit errors are not yet folded into the band (turn never completes).

## What “energy proxy on the chip” means

The **savings chip** (left tag) is **not** wall power or kWh today. It shows **prompt efficiency** in plain language:

| Chip text (v1) | Meaning |
|----------------|---------|
| `~N% prompt savings` | `estimatedPromptTokens` vs `counterfactualPromptTokens` (full client history for the same turn). |
| `~N prompt tok` | Actual prompt size when there is no counterfactual gap (0% or missing baseline). |

**Energy proxy** refers to **`planeManifest.ncpE.energyProxy`** (NCP-E): a **dimensionless compute sketch**, not measured GPU joules.

```text
energyProxy ≈ estimatedPromptTokens × forwardPasses + estimatedOutputTokens × forwardPasses
```

`forwardPasses` includes main completion plus tool rounds (and an extra pass when P0 compile runs). It is useful for **comparing arms** in ECAN lab reports and parity eval — same unit as in [`energy-quantification.md`](ecan/energy-quantification.md) when real `E_gpu` is unavailable.

**v1 choice:** the chat chip does **not** show `energyProxy` (avoids implying “watts saved”). **v1.1 optional:** append a muted second line or tooltip, e.g. `NCP-E proxy 12.4k`, with helper copy: *estimate only — not metered power*.

## Decisions (v1 — shipped)

| Topic | Decision |
|-------|----------|
| **Savings baseline** | **UI chips:** running sum through this message of per-turn `estimatedPromptTokens` vs per-turn `counterfactualPromptTokens` (each turn still includes full tool-loop prefills). Not per-message content size. |
| **OWM vs baseline (budget)** | **Pass-1:** OWM section uses **absolute** `OWM_PROJECTION_BLOCK_MAX_CHARS` + rollup + per-turn body caps (`OWM_PROJECTION_TURN_BODY_MAX_CHARS`), **not** ≤ prior transcript. Counterfactual remains naive full-history replay of the same turn. `shrinkOwmProjectionBlock` drops hints/rollup before turn bullets. Per checkpoint: prefer tightened episodic over public; neural hints always eligible when present. |
| **Tool-loop tokens** | `estimatedPromptTokens` = **sum** of prefill across all LLM calls in the turn (hybrid ledger pointers). `counterfactualPromptTokens` adds inline tool-body cost vs pointers. See [`ecan-tool-result-offload.md`](ecan-tool-result-offload.md). |
| **Session ECAN/BASELINE chips** | **Sum per-turn cumulative prefill** (each turn ≈ system+MCP+2× tool rounds), not pass-1 only. Short tabs: savings are **3–10%** until history is long; **~14k system** counts on every LLM round on both arms. |
| **ECAN off / companion** | Still emit a lightweight `planeManifest`; projection is **full_history**, so savings % is usually **0**; risk band **Companion**. |
| **Show 0% savings?** | **No** on the chip — show `~N prompt tok` instead when percent ≤ 0 or unknown. Tab strip uses **sum of turn prompt tokens** (`~N prompt tok`) as the accumulated fallback; `— save` only when no token samples. |
| **Floor vs variable-slice** | Tooltip (not chip face) surfaces `ncpESlices.sharedFloorPromptTokens` and variable-slice ε when present; “at floor” copy when gross % ≤ 0. Lab/reports may quote gross and variable-slice ε separately. |
| **Persistence** | **Dexie:** `planeManifest` on each assistant `StoredChatMessage` (DB v3). Tab rollup computed client-side; API `ecan_turn_metrics` unchanged for lab. |
| **Copy / risk label** | User-facing: **“Companion”** when P4 is not active; otherwise **Low / Medium / High risk** (+ blocked tool count when &gt; 0). Not “assurance level” in v1 (less jargon). |
| **Tab strip** | Dual micro-label only after ≥1 assistant turn with a manifest. |
| **Deterministic only** | Risk band from manifest + P4 counts — no LLM judge on the hot path. |

## v1.1 decisions (shipped)

| Topic | Decision |
|-------|----------|
| **Pre-turn 400 audits** | Increment `ecanPreTurnAuditFailures` on the chat tab (Dexie) when `POST /chat/stream` returns **400** before SSE. Session risk ≥ **medium** (≥2 failures → **high**). |
| **Delegation scope** | Child tab with `delegationMeta.scopesLocked` bumps turn + session risk to at least **medium**. |
| **Companion baseline fallback** | If `counterfactualPromptTokens` missing or ≤ actual: `rollingAvg(prior turns) × promptMessageCount` (client-side; tunable). |
| **NCP benchmark arms** | When lab benchmark mode is on, prefix savings chip / tab save label with arm short tag (`A` / `B` / `C` / `ECAN`) from tab `ncpBenchArm` or manifest. |
| **Server rollup API** | **Not planned** — Dexie + per-message `planeManifest` remain source for tab strip. |

## Still open

| Topic | Options |
|-------|---------|
| **Energy proxy on chip** | Tooltip only — not on the chip face (v1). |
| **Pre-turn audit copy** | Classify API errors (`errorClass`) and show **assurance blocked** (warn), not red error — see [`chat-assurance-vs-errors.md`](chat-assurance-vs-errors.md). Optional tooltip with last deny text on tab risk chip. |

## References

- [`ncp-quality-judging.md`](ncp-quality-judging.md)
- [`energy-quantification.md`](ecan/energy-quantification.md)
- [`ecan-bolt-on.md`](ecan-bolt-on.md)
- P4: [`docs/ecan-mapping.md`](../docs/ecan-mapping.md)