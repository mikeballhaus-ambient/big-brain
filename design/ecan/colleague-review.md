# ECAN — colleague review packet

**Purpose:** Share feedback on ECAN. Send **[`ecan-framework-specification-v1.0.pdf`](ecan-framework-specification-v1.0.pdf)** or the `.md` source (CC BY 4.0).

---

## Suggested reading

| Priority | Document | Notes |
|----------|----------|--------|
| **Required** | [`ecan-framework-specification-v1.0.pdf`](ecan-framework-specification-v1.0.pdf) | Framework spec v1.0 (~30 min) |
| Optional | [`executive-summary.md`](executive-summary.md) | Shorter primer |
| Optional | `energy-quantification.md`, `owm-storage-options.md` | Extended detail; duplicated in whitepaper at summary level |

---

## What is documented end-to-end (this stage)

| Layer | Coverage | Where |
|-------|----------|--------|
| **Problem & motivation** | Energy, VRAM, context waste, datacenter angle | Whitepaper §1–2, executive-summary §1 |
| **Vocabulary** | ECAN, SPINE (P0–P4), OWM, CCP, NCP, P4 Gate | Whitepaper §3–4, §11; README |
| **Per-turn lifecycle** | CCP phases + sequence diagram | Whitepaper §6; executive-summary §6 |
| **Working memory** | Objects, vs P1, backends catalog | Whitepaper §5; `owm-storage-options.md` |
| **Evaluation honesty** | NCP rules; NCP-E energy methodology | Whitepaper §7; `energy-quantification.md` |
| **Efficiency claim** | ~**30%** planning-average ε (hypothesis); workload bands | `energy-quantification.md` §5–8 |
| **Example profile** | Generic companion/agent stack mapping | Whitepaper §8 |
| **Non-goals** | No new transformer, no 4B=70B, P4 ≠ bigger LLM | Whitepaper §4.3, §9; executive-summary |
| **Known holes** | Explicit open list | Whitepaper §10; below |

---

## Intentional gaps (not overselling)

| Gap | Why deferred |
|-----|----------------|
| **CompetenceProgram** JSON Schema | Needs implementation prototype + failure modes |
| **OWM checkpoint** canonical schema + versioning | Backend choice still open |
| **Neural-memory MCP** tool contract | Profile doc after one reference server |
| **NCP task battery** (golden scenarios) | Define with first reference implementation |
| **Security** (injection, exfiltration, retention) | Needs threat model pass |
| **Plane manifest** wire format | Product-specific |
| **Measured ε** | No production A/B yet — only methodology + scenarios |

Reviewers should treat efficiency numbers as **planning hypotheses** until NCP-E benchmarks exist.

---

## Questions we want from colleagues

1. **Architecture:** Is SPINE + CCP coherent, or redundant with agent frameworks you already use?
2. **OWM:** Is checkpoint + ledger enough, or missing standard primitives (skills, state machines)?
3. **P4 Gate:** Is “no silent bigger model” too strict for real products?
4. **NCP / NCP-E:** What minimum task battery would you trust for a public ε claim?
5. **Naming:** ECAN / SPINE / OWM — clarity vs collision with existing terms?
6. **Publishability:** What would you require before citing this externally (schema, bench, legal)?

---

## How to give feedback

Reply with doc section refs (e.g. `whitepaper.md §6.2`) or inline comments. This folder stays **product-neutral**; adopters document their own reference implementations separately.

---

*Review packet v1 — entry point: [`README.md`](README.md).*