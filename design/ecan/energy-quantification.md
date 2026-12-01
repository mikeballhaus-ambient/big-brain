# ECAN — energy and resource quantification

**Status:** Supplement — methodology also summarized in **whitepaper §7**. Illustrative numbers, not measured production data.

**Positioning (honest):** ECAN can help **all LLM deployments** spend less compute per useful turn when **OWM**, **CCP**, and **SPINE** planes are used instead of ever-growing raw chat context. This document defines **how to estimate** savings; it does not claim a fixed global percentage until benchmarks exist.

**Related controversy:** Large inference datacenters draw grid power and cooling water. Software efficiency reduces **per-request energy**, which scales to **MWh** at traffic volume and indirectly affects **water** via facility heat rejection (site-specific PUE and water policy).

---

## 1. What ECAN can reduce

| Source | Mechanism |
|--------|-----------|
| **Context bloat** | **OWM** replaces full transcript replay with checkpoints + bounded “recent” window |
| **Repeated prefill** | Many APIs re-process **entire** chat history each turn → quadratic token work over a session |
| **RAG dump** | **P1** retrieves **k** chunks instead of pasting corpora into prompt |
| **Failed turns** | **CCP** + **P4 Gate** cut hallucination–correction loops |
| **CCP overhead** | Extra compile/render pass on **smaller** context — net can still win |

What ECAN does **not** automatically reduce: idle GPU power in under-provisioned datacenters, embedding indexing jobs, training, or traffic growth from **new** agent use cases.

---

## 2. Core metrics (per turn and per session)

Collect these for **baseline** (single-shot chat + full history) vs **ECAN** (CCP + OWM):

| Metric | Symbol | Notes |
|--------|--------|-------|
| Prompt tokens processed | `T_in` | Includes system, history, RAG, tools |
| Generated tokens | `T_out` | Assistant completion(s) |
| Forward passes | `N_pass` | ECAN often 2 (compile + render) |
| Wall time | `t` | Pre-fill vs decode split if available |
| GPU energy | `E_gpu` | kWh — `nvidia-smi`, DC power, or CodeCarbon |
| Server energy | `E_srv` | Often `1.3–2.0 × E_gpu` (fans, CPU, networking) |

**Session totals:** sum over turns `t = 1..T`.

**Primary ECAN efficiency KPI (documentation):**

```text
ε = 1 − (E_ECAN / E_baseline)
```

Also report **quality** (task success) so savings are not from destructive shortcuts (see **NCP** in whitepaper).

---

## 3. Why chat context dominates (order of growth)

### 3.1 Naive full-history replay

If turn `t` sends all prior messages again, prompt length grows ~linearly with `t`. **Total prompt tokens processed** over `T` turns:

```text
Σ T_in(t) ≈ T + 2T + 3T + …  ~  O(T²)   (in tokens × turns constant)
```

Example (rough): 30 turns, history grows ~2k tokens/turn added → average prompt ~32k tokens/turn → **~1M token-prefills** cumulative.

### 3.2 ECAN-style bounded context

If each turn loads **checkpoint** ~`C` tokens + **retrieve** ~`R` + **recent** ~`U` (constants with rollup), per turn:

```text
T_in(t) ≈ C + R + U + |CompetenceProgram|     ~  O(1) per turn
```

With **CCP** two passes: multiply P0 compute by `N_pass ≈ 2` but on **much smaller** `T_in`.

Example: `C+R+U ≈ 3k`, 30 turns → **~90k** token-prefills cumulative (before 2× CCP). Even with 2× passes → **~180k** vs **~1M** → **~80%** fewer prompt tokens in this toy scenario.

**Reality check:** Savings depend on how chatty the baseline is, RAG size, and whether the baseline already uses summarization. **Measure, don’t assume.**

### 3.3 Prefill vs decode energy

- **Prefill** (prompt processing) is **superlinearly painful** for long contexts (attention over full sequence).
- **Decode** scales ~linearly with `T_out`.

Long-chat waste is mostly **repeated prefill of stale history** — exactly what **OWM** targets.

Published work notes that many public calculators **undercount prompt energy** by counting generation only; ECAN quantification should **always include prefill** ([arXiv:2407.16893](https://arxiv.org/html/2407.16893v1), datacenter surveys citing inference SLOs and batching).

---

## 4. Energy per request — literature anchors (not ECAN-specific)

Use these as **calibration**, then apply your measured `ΔT_in` or `ΔE`.

| Source | Order of magnitude |
|--------|---------------------|
| Llama-3-70B, long output, GPU+server ~**0.017–0.02 kWh**/request (medium prompt) | Nature Sci Rep 2024 ([doi:10.1038/s41598-024-76682-6](https://doi.org/10.1038/s41598-024-76682-6)) |
| Llama-3-70B ~**2.3×10⁻³ kWh**/response (table avg, specific hardware) | “Price of Prompting” ([arXiv:2407.16893](https://arxiv.org/html/2407.16893v1)) |
| Llama-2-70B **4–9.4 Wh** per request depending on batching/SLO | Cited in datacenter water/energy surveys ([arXiv:2412.03716](https://arxiv.org/html/2412.03716v2)) |

**Rule of thumb for modeling (until you profile):**

```text
E_baseline ≈ e_prefill(T_in) + e_decode(T_out)
```

If `e_prefill` is ~60–80% of total on **long** chats, a **40%** cut in `T_in` can yield **25–35%** request energy savings before counting fewer retry turns.

---

## 5. Worked scenarios (illustrative only)

Assumptions stated explicitly; replace with measured runs from a reference harness or production telemetry.

### Scenario A — Long agent thread (30 turns)

| | Baseline | ECAN (est.) |
|--|----------|-------------|
| Cumulative prompt tokens | ~1.0M | ~0.18M (3k × 30 × 2 passes) |
| Relative prompt work | 1.0 | ~0.18 |
| Extra decode (compile JSON) | — | +small |

If prompt energy is **70%** of baseline **0.02 kWh**/turn average → baseline session **~0.6 kWh** prompt-dominated; ECAN **~0.15–0.25 kWh** same quality tier → **ε ≈ 50–75%** session energy *if* quality held (must prove via NCP).

### Scenario B — Single Q&A with huge paste

| | Baseline | ECAN |
|--|----------|------|
| User pastes 50k-token doc in chat | 50k prefill | P1 retrieve 4k + checkpoint 0.5k |
| `T_in` | 50k | ~5k |

Prefill-heavy → **~90%** token reduction possible on that turn (not entire datacenter).

### Scenario C — Datacenter fleet (order of magnitude)

Assume **10⁸ requests/day**, **0.015 kWh** average/request → **1.5 GWh/day**.

| Fleet-wide ε | Energy avoided / day |
|--------------|---------------------|
| 10% | 150 MWh |
| 25% | 375 MWh |
| 40% | 600 MWh |

**Water:** facility-dependent. Example from literature for one Llama-3-70B “page” of output: **~70 ml** operational water ([doi:10.1038/s41598-024-76682-6](https://doi.org/10.1038/s41598-024-76682-6)) — proportional scaling is **rough**; use energy savings × site **WUE** for serious claims.

---

## 6. NCP-E — proposed efficiency sub-score

Extend **NCP** with **NCP-E** (energy):

| Field | Definition |
|-------|------------|
| `E_baseline` | Golden task, full-history / naive RAG profile |
| `E_ecan` | Same task, ECAN profile |
| `ε` | `1 − E_ecan/E_baseline` |
| `T_in_delta` | Token delta (sanity check) |
| `Q_delta` | Task success delta (must be ≥ agreed floor) |

**Report together:** “ε = 0.32 at Q parity 0.98” not “ε = 0.32” alone.

---

## 7. Measurement plan (when implementation exists)

1. **Synthetic sessions** — scripted multi-turn tasks with fixed gold answers; sweep `T` = 10, 30, 100 turns.
2. **Harness** — log `T_in`, `T_out`, `N_pass` from provider; optional `nvidia-smi` integration in Compose.
3. **Ablations** — baseline vs OWM-only vs CCP+OWM vs full SPINE.
4. **Models** — at least one small (4–8B) and one large (70B-class) to show **scale invariance**.
5. **Publish** — table of ε with hardware, batching, SLO disclosed.

Until then, cite **this doc** as methodology; cite **Scenario** tables as **hypothesis**, not results.

---

## 8. Claims discipline (public messaging)

| OK | Not OK |
|----|--------|
| “ECAN is designed to cut wasted prompt tokens and measure savings with NCP-E.” | “ECAN saves 40% of datacenter power globally.” |
| “In scenario A, illustrative math suggests large session-level prefill reductions.” | “ECAN solves datacenter water controversy.” |
| “Savings require proper OWM/CCP; we publish ε with quality constraints.” | “Enable ECAN flag = green AI certified.” |

---

## 9. Open research

- Fit `e_prefill(n)` per model/GPU from adopters’ deployment profiles.
- CHW vs air cooling water attribution per MWh saved.
- Embodied carbon of extra API/MCP storage vs GPU savings (usually small at session scale).
- Interaction with **KV cache reuse** APIs (incremental deltas vs full history).

---

*Methodology v0 — extend with measured tables when benchmarks exist.*