---
title: "ECAN: Externalized Cognition Attention Network for Efficient LLM Agents"
subtitle: "Framework Specification · Version 1.0"
author: |
  Michael Ballhaus\
  Ambient Technology Group\
  Correspondence: mike@ambienttechnologygroup.com\
  November 30, 2026 · License: CC BY 4.0 · DOI: 10.5281/zenodo.24703888
toc: true
toc-depth: 2
fontsize: 11pt
geometry: margin=1in
linkcolor: NavyBlue
urlcolor: NavyBlue
mainfont: Liberation Serif
monofont: Liberation Mono
abstract: |
  Large language models (LLMs), from edge GPUs to datacenter fleets, incur rising cost per token, waste compute on repeated long-context prefill, and contribute to regional power and cooling demand. ECAN (Externalized Cognition Attention Network) is a software framework that treats the generative model as one lexical plane in a multi-plane stack—not as the sole store of working memory or multi-step reasoning.

  ECAN defines SPINE (five competence planes P0–P4), OWM (Offloaded Working Memory), CCP (Competence Compiler Pattern for per-turn orchestration), and NCP (Neural Capacity Parity, including energy via NCP-E). The goal is higher effective task capacity per watt at any model scale, by reducing wasted prompt tokens and failed turns—not by equating parameter counts across tiers.

  When ECAN patterns are applied consistently, a planning-grade average energy reduction of roughly 30% per useful agent request is a reasonable hypothesis pending measurement; workload-specific results must be reported with quality constraints.

  The same plane separation supports **structural assurance**: policy and validation on P4 (assurance), not only instructions inside the model’s context. An expanded treatment—audit gates, working-memory provenance, and orchestration guardrails—is in **Framework Specification v1.1 (draft)** in the project repository.

  Keywords: LLM agents; retrieval-augmented generation; working memory; inference efficiency; datacenter energy; agent assurance.
---

## 1. Introduction

### 1.1 Problem

Most agent systems assume: (1) conversation state lives in the **context window**; (2) quality scales with **model size** or **context length**; (3) failure is addressed with **more tokens** or a **larger model**. That pattern misallocates work: approved facts belong in **retrieval**; durable task state belongs in **storage**; environment interaction belongs in **tools**; language and planning belong in **P0**; policy belongs in an **orchestrator**.

### 1.2 Contribution

ECAN names a coherent **externalized cognition** pattern: **OWM** for episodic state, **CCP** for compile–execute–render–commit turns, **SPINE** for plane responsibilities, and **NCP/NCP-E** for honest quality and efficiency measurement. The framework applies to small local models and to large datacenter deployments.

### 1.3 Claims discipline

| ECAN claims | ECAN does not claim |
|-------------|---------------------|
| Better use of compute via orchestration and OWM | A new transformer architecture |
| Measurable efficiency when profiled (NCP-E) | Fixed global “% green AI” without benchmarks |
| Complement to hardware efficiency gains | “4B = 70B” on raw benchmarks |
| P4 Gate without silent swap to bigger chat weights | Replacing ingest policy, SSRF, or human oversight |

---

## 2. Background

### 2.1 Energy and context

Inference energy scales with **tokens processed**, especially **prefill** over long histories. Agent products that **replay full chat logs** each turn create **superlinear** cumulative prompt work over multi-turn sessions. Datacenter expansion amplifies grid and cooling impact; **software attention budgets** are a lever independent of silicon generation.

### 2.2 Externalized cognition

Cognitive science and HCI long treat **working memory** as limited; humans offload to notes, files, and tools. ECAN makes that offload **architectural** for LLM agents: structured **checkpoints** instead of narrative re-ingestion; **retrieval** instead of corpus paste; **tools** instead of guessed live state.

### 2.3 Honesty vs dual-model routing

**Dual-model routing** (escalate to a larger generative model on failure) is valid but is **not** the ECAN efficiency narrative. **P4 Gate** uses retry, narrower retrieval, OWM clarification, and human handoff—not a second chat checkpoint on the hot path. A **reference** model used only in **NCP** benchmarks is acceptable.

---

## 3. Architecture overview

### 3.1 Named elements

| Name | Role |
|------|------|
| **ECAN** | Umbrella framework |
| **SPINE** | Five planes P0–P4 (topology) |
| **OWM** | Offloaded Working Memory (P3) |
| **CCP** | Competence Compiler Pattern (per-turn cycle) |
| **NCP** | Neural Capacity Parity (evaluation) |
| **NCP-E** | Energy efficiency sub-score under NCP |

### 3.2 Lifecycle

```text
Between turns:  OWM persists checkpoints and control state (P3)
Each turn:      CCP drives P0, P1, P2, P3 under P4 Gate policy
Over time:      NCP / NCP-E scores quality and efficiency vs baselines
```

![ECAN lifecycle: CCP, SPINE planes, OWM, and NCP evaluation](figures/fig-01-ecan-overview.png)

*Figure 1 — ECAN lifecycle (source: `figures/fig-01-ecan-overview.mmd`).*

### 3.3 Effective capacity (informal)

> **EC** ≈ Σ **value**(P0–P4) − **penalties**(context bloat, hallucination, tool failure)

Formal scoring belongs to **NCP** (Section 7).

---

## 4. SPINE topology

### 4.1 Planes (P0→P4)

| Id | Plane | Function | Typical artifacts |
|----|-------|----------|-------------------|
| **P0** | Lexical | Language, voice, structured programs, final prose | Chat LLM |
| **P1** | Semantic | User-approved facts, citations | Vector index, corpora |
| **P2** | Procedural | Live environment | MCP, HTTP, DB tools |
| **P3** | Episodic | Working memory across turns | OWM checkpoints, todos, ledger |
| **P4** | Assurance (Gate) | Policy, validation, retry, human handoff | **Deterministic orchestrator** (rules/schema; not LLM-as-judge on the hot path) |

### 4.2 Mnemonic

**SPINE**: **S**emantic, **P**rocedural, **I**nference (P0), episodic (**E**), gover**N**ance (P4). Specifications use **P0–P4** indices, not letter order.

### 4.3 P4 Gate behaviors

- Re-run **CCP** with narrower retrieval or decomposed subquestions.
- Write **OWM** and request user decisions.
- Reject invalid **CompetenceProgram** payloads.
- Escalate to **human** review.

---

## 5. OWM — Offloaded Working Memory

### 5.1 Purpose

OWM holds **active task state** outside the GPU: goals, constraints, decisions, open questions, and pointers to P1—not an ever-growing chat transcript.

### 5.2 Core objects

| Object | Description |
|--------|-------------|
| **Checkpoint** | Versioned snapshot of task state |
| **Todo / plan item** | Ordered work with status |
| **Decision ledger** | Append-only commitments |
| **Rollup** | Hierarchical summary of child checkpoints |
| **Pointer** | References into P1 without inlining text |

### 5.3 OWM vs semantic (P1) memory

| P1 (RAG) | P3 (OWM) |
|----------|----------|
| Approved corpus facts | Session- and task-specific control state |
| Similarity retrieval | Retrieval by id, keys, or graph |
| Shared corpora | Scoped by agent, session, or project |

### 5.4 Storage backends (options)

Implementations may combine backends; each should define scope, retention, and read-your-writes across CCP phases.

| Option | Description |
|--------|-------------|
| Host orchestrator store | SQLite, Postgres, or files under session API |
| MCP neural-memory server | Tools such as `checkpoint_read`, `checkpoint_write`, `todo_*` |
| Filesystem artifact tree | Versioned JSON/YAML checkpoints |
| Embedded KV | Redis-class session store with TTL |
| Hybrid API + MCP | Canonical store in API; MCP exposes agent tools |
| Vector-indexed episodic | Fuzzy “where was I?” over summaries (layer on ledger, not replacement) |
| Encrypted user vault | Client- or user-held ciphertext blobs |

### 5.5 Energy rationale

OWM cuts **input tokens per turn** and **retry loops**, reducing prefill-dominated energy—especially when P0 remains resident while P1/P2 access is sparse.

---

## 6. CCP — Competence Compiler Pattern

### 6.1 Phases

| Phase | Owner | Output |
|-------|--------|--------|
| **Compile** | P0 | **CompetenceProgram** (structured plan, not user prose) |
| **Execute** | Orchestrator + P1 + P2 + P3 | Evidence pack, tools, checkpoints |
| **Render** | P0 | Answer streamed with **frozen** evidence |
| **Commit** | Orchestrator + P3 | OWM updates if state changed |

### 6.2 CompetenceProgram (conceptual fields)

- `intent` — answer, how_to, tool_task, clarify, …
- `subquestions[]` — optional decomposition
- `retrieve` — scope, queries, k, filters
- `tools[]` — procedural calls with rationale
- `memory` — OWM read/write keys and merge strategy
- `confidence` — self-report plus orchestrator gates
- `render` — style hints (orthogonal to persona config)

**P4 Gate** validates size, allowed tools, dataset scope, and security policy before execute.

### 6.3 Turn sequence

![CCP turn sequence across User, Orchestrator, P0–P2, and OWM](figures/fig-02-ccp-sequence.png)

*Figure 2 — CCP per-turn sequence (source: `figures/fig-02-ccp-sequence.mmd`).*

### 6.4 Versus single-shot chat

**Single-shot:** full history + RAG + one completion.  
**CCP:** plan → bind evidence → answer → persist state. P0 specializes in **structure and language**, not retaining the entire project in KV cache.

---

## 7. Evaluation — NCP and NCP-E

### 7.1 Neural Capacity Parity (NCP)

**NCP** asks: on a fixed task battery, how close does **ECAN** come to a **reference** stack, and at what cost in tokens, latency, and energy?

**Rules:**

- Reference tier is a **benchmark instrument**, not a runtime dependency.
- Generative model escalation on the hot path is **non-ECAN** for scoring (report separately if used).
- Scores are **task-defined**: tool success, grounding, multi-step completion—not generic knowledge exams alone.

**Dimensions:** task success, grounding, stability (checkpoint resume), efficiency (NCP-E).

### 7.2 NCP-E — energy efficiency

**Primary KPI:**

> ε = 1 − (E_ECAN / E_baseline)

Measure per turn: prompt tokens `T_in`, output tokens `T_out`, forward passes `N_pass`, wall time, and GPU or server energy *E* where available. Report **ε together with quality parity** (e.g. ε = 0.32 at task success 0.98), never efficiency alone.

**Mechanisms ECAN reduces:**

| Mechanism | Effect |
|-----------|--------|
| OWM vs full-history replay | Lower `T_in`; avoids O(T²) cumulative prefill over sessions |
| Bounded P1 retrieve vs corpus paste | Lower prefill on large documents |
| Fewer failed turns | Fewer repeat completions |
| CCP two-pass on smaller context | May add `N_pass` but net win on long threads |

**Illustrative 30-turn session (not measured):** naive cumulative prompt tokens ~1M vs ECAN-shaped ~180k (with two CCP passes)—order-of **~80%** token reduction in that toy model. If prefill is ~70% of energy, session ε might reach **~50–75%** only if **NCP** shows quality parity.

**Planning average (mixed traffic):** roughly **~30%** energy per useful request when ECAN is applied consistently—a hypothesis until benchmarked.

**Workload bands (hypothesis):**

| Workload | Typical ε band |
|----------|----------------|
| Short single-turn | ~0–15% |
| Typical agent chat | ~15–35% |
| Long threads, full history baseline | ~40–70% |
| Huge paste-in-prompt | ~50–85% on those turns |

**Claims discipline:** Do not assert global datacenter savings without fleet ε measured at stated quality floors.

### 7.3 Benchmarking practice

1. Script multi-turn golden tasks (10–100 turns).
2. Log `T_in`, `T_out`, `N_pass`, and energy where possible.
3. Ablate: baseline vs OWM-only vs CCP+OWM vs full SPINE.
4. Test multiple model scales to demonstrate ECAN is not small-model-only.
5. Publish hardware, batching, and SLO with results.

---

## 8. Example deployment profile

A **local-first companion or agent** might map:

| ECAN element | Typical implementation |
|--------------|------------------------|
| P0 | Hosted chat LLM (OpenAI-compatible API or local weights) |
| P1 | Per-corpus vector index with user-approved ingest |
| P2 | MCP or native connectors |
| P3 | OWM backend from Section 5.4 |
| P4 | Orchestrator validation, retry, human handoff |
| CCP | Pipeline: compile → execute → render → commit |
| NCP / NCP-E | Golden tasks plus token and energy telemetry |

Adopters should publish **baseline vs ECAN-shaped** runs to substantiate the framework.

---

## 9. Related approaches

| Approach | Relation to ECAN |
|----------|------------------|
| RAG-only agents | P1 without OWM/CCP discipline |
| Dual-model routing | Compatible; excluded from ECAN efficiency claims when used as rescue |
| Long-context models | Compete on tokens; ECAN competes on orchestration |
| Weight distillation | May improve P0; orthogonal to OWM |
| Agent frameworks with memory tools | Partial overlap; ECAN normative **CCP** and **NCP** complete the pattern |

---

## 10. Limitations and future work

- **CompetenceProgram** and **OWM checkpoint** JSON Schemas are not finalized.
- **Neural-memory MCP** tool contract remains to be standardized.
- **Security:** checkpoint injection, tool exfiltration, retention—require threat modeling.
- **Plane manifest** wire format for audit UX is unspecified.
- **KV cache reuse** APIs may change the baseline vs ECAN token delta.

---

## 11. Conclusion

ECAN externalizes cognition across **SPINE** planes, persists task state in **OWM**, runs each turn under **CCP**, and proves outcomes with **NCP** and **NCP-E**. The pattern targets **less wasted attention**—and therefore **less energy**—for LLMs at any scale, without conflating software orchestration with larger parameter counts. Measured adoption should report quality and efficiency together.

---

## 12. Glossary

| Term | Definition |
|------|------------|
| **ECAN** | Externalized Cognition Attention Network |
| **SPINE** | Five-plane competence topology (P0–P4) |
| **OWM** | Offloaded Working Memory (P3) |
| **CCP** | Competence Compiler Pattern |
| **NCP** | Neural Capacity Parity |
| **NCP-E** | Energy efficiency component of NCP |
| **CompetenceProgram** | Structured plan from CCP compile phase |
| **Gate (P4)** | Assurance plane; non-generative policy |
| **Plane manifest** | Turn-level audit of which planes contributed |

---

## References

1. Kaack, L. H. et al. Reconciling narratives on environmental impact of LLMs. *Scientific Reports* (2024). https://doi.org/10.1038/s41598-024-76682-6  
2. Samsi, S. et al. The Price of Prompting: Profiling Energy Use in LLM Inference. arXiv:2407.16893 (2024).  
3. Water efficiency and inference energy context in datacenter LLM deployment surveys. arXiv:2412.03716 (2024).

---

## License

Copyright © 2026 **Michael Ballhaus**.

This work is licensed under the **Creative Commons Attribution 4.0 International License** (CC BY 4.0). To view a copy of this license, visit https://creativecommons.org/licenses/by/4.0/.

You may share and adapt this whitepaper with **attribution**. Efficiency figures labeled **hypothesis**, **illustrative**, or **planning-grade** are not certified production measurements unless a future revision states otherwise.

**Citation (recommended):**

> Ballhaus, M. (2026). *ECAN: Externalized Cognition Attention Network for Efficient LLM Agents* — Framework Specification v1.0. Ambient Technology Group. Zenodo. https://doi.org/10.5281/zenodo.24703888. CC BY 4.0.

---

## Document revision history

| Version | Date | Summary |
|---------|------|---------|
| 0.x | 2026-11 | Internal drafts (`whitepaper.md` lineage) |
| **1.0** | 2026-11-30 | First published framework specification (CC BY 4.0, figures, PDF) |
| **1.0 (repo)** | 2026-12-01 | Abstract note: P4 assurance; v1.1 draft in repo (not yet Zenodo) |