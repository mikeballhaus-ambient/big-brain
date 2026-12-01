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
| **Session tab strip** | Cumulative savings % or NCP-E delta vs counterfactual (arm A or estimated full history) | Session **risk band** (e.g. low / med / high) from rolling P4 outcomes: blocked tools, HA catalog rejects, spawn attempts, delegation without manifest in HA |
| **Assistant turn footer** | Compact chip: `~N prompt tokens` vs baseline delta; optional energy proxy when metrics exist | Compact chip: risk for **this turn** — e.g. `assurance: standard`, `0 blocked`, or `1 spawn blocked` with color cue |

**Layout:** Show **both** chips on the same row (savings left, risk right) on each assistant bubble; tab strip shows both as a dual micro-label under the tab title.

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
| **Savings baseline** | Per turn: **full client transcript** token estimate (`counterfactualPromptTokens`) vs **tokens actually sent** (`estimatedPromptTokens`). Not rolling average × message count. |
| **ECAN off / companion** | Still emit a lightweight `planeManifest`; projection is **full_history**, so savings % is usually **0**; risk band **Companion**. |
| **Show 0% savings?** | **No** on the chip — show `~N prompt tok` instead when percent ≤ 0 or unknown. Tab strip uses `— save` when no positive average. |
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
| **Pre-turn audit copy** | Optional tooltip with last 400 error text (privacy / length). |

## References

- [`ncp-quality-judging.md`](ncp-quality-judging.md)
- [`energy-quantification.md`](ecan/energy-quantification.md)
- [`ecan-bolt-on.md`](ecan-bolt-on.md)
- P4: [`docs/ecan-mapping.md`](../docs/ecan-mapping.md)