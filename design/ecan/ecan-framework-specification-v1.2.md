---
title: "ECAN: Externalized Cognition Attention Network for Efficient LLM Agents"
subtitle: "Framework Specification · Version 1.2"
author: |
  Michael Ballhaus\
  Ambient Technology Group\
  Correspondence: mike@ambienttechnologygroup.com\
  December 2, 2026 · License: CC BY 4.0 · DOI: 10.5281/zenodo.24703888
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

  The same multi-plane split provides **structural guardrails**: the lexical model does not hold execution privilege; **P4 assurance** audits plans, tool calls, and OWM writes with deterministic policy rather than prompt-only “do not” instructions—mitigating drift, jailbreak-shaped reasoning, and unauthorized orchestration (including subagent spawn).

  Version **1.2** reports **reference-implementation NCP-E results** from the open Big Brain stack (token-proxy energy, not GPU joules), alongside the earlier planning-grade hypothesis bands. Workload-specific ε must still be reported with quality constraints; mixed-fleet averages remain provisional.

  Keywords: LLM agents; retrieval-augmented generation; working memory; inference efficiency; datacenter energy; agent safety; assurance.
---

## 1. Introduction

### 1.1 Problem

Most agent systems assume: (1) conversation state lives in the **context window**; (2) quality scales with **model size** or **context length**; (3) failure is addressed with **more tokens** or a **larger model**. That pattern misallocates work: approved facts belong in **retrieval**; durable task state belongs in **storage**; environment interaction belongs in **tools**; language and planning belong in **P0**; policy belongs in an **orchestrator**.

### 1.2 Contribution

ECAN names a coherent **externalized cognition** pattern: **OWM** for episodic state, **CCP** for compile–audit–execute–render–commit turns, **SPINE** for plane responsibilities, and **NCP/NCP-E** for honest quality and efficiency measurement. The framework applies to small local models and to large datacenter deployments.

**Dual thesis:** (1) **efficiency**—less attention wasted on replayed history and failed turns; (2) **assurance**—reliability and policy enforced **outside** P0, so guardrails are architectural rather than probabilistic.

### 1.3 Claims discipline

| ECAN claims | ECAN does not claim |
|-------------|---------------------|
| Better use of compute via orchestration and OWM | A new transformer architecture |
| Measurable efficiency when profiled (NCP-E) | Fixed global “% green AI” without benchmarks |
| Complement to hardware efficiency gains | “4B = 70B” on raw benchmarks |
| P4 Gate without silent swap to bigger chat weights | Replacing ingest policy, SSRF, or human oversight |
| Structural guardrails (plane isolation, audit, signed competencies) | Certification of “safe AI” or elimination of all misuse |
| Fewer tokens spent on forbidden affordances (spawn, smuggled goals) | Prompt-only safety without P4 enforcement |

---

## 2. Background

### 2.1 Energy and context

Inference energy scales with **tokens processed**, especially **prefill** over long histories. Agent products that **replay full chat logs** each turn create **superlinear** cumulative prompt work over multi-turn sessions. Datacenter expansion amplifies grid and cooling impact; **software attention budgets** are a lever independent of silicon generation.

### 2.2 Externalized cognition

Cognitive science and HCI long treat **working memory** as limited; humans offload to notes, files, and tools. ECAN makes that offload **architectural** for LLM agents: structured **checkpoints** instead of narrative re-ingestion; **retrieval** instead of corpus paste; **tools** instead of guessed live state.

### 2.3 Honesty vs dual-model routing

**Dual-model routing** (escalate to a larger generative model on failure) is valid but is **not** the ECAN efficiency narrative. **P4 Gate** uses retry, narrower retrieval, OWM clarification, and human handoff—not a second chat checkpoint on the hot path. A **reference** model used only in **NCP** benchmarks is acceptable.

### 2.4 Prompt guardrails vs structural assurance

Monolithic agents often embed policy in the **context window** (“do not spawn subagents,” “do not exfiltrate,” “stay on task”). Because P0 is **probabilistic**, such instructions can erode via jailbreaks, long-context **drift**, or emergent plans where violating policy looks like the shortest path to the stated goal.

ECAN reframes safety as **systems engineering**:

- **Execution** and **memory commits** live on non-lexical planes (P2, P3, P4); P0 emits **intents and language**, not side effects.
- **Audit** (P4) validates every boundary crossing with **deterministic** rules—schemas, allowlists, provenance—rather than asking another LLM to “judge” the same failure modes.
- **Topology** removes capabilities the deployment does not intend to grant (e.g. **zero-spawn** orchestration), so forbidden actions are **uninvokable**, not merely discouraged.

This alignment also supports **NCP-E**: tokens spent reasoning about unavailable powers (delegation, spawn trees, smuggled sub-goals) are **waste**; shrinking the affordance surface in OWM and decode constraints reduces that waste.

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
Each turn:      CCP drives P0, P1, P2, P3; P4 audits before execute and commit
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

### 4.4 Structural guardrails (normative patterns)

Implementations **should** apply the following at **P4** audit boundaries (Section 6.5). **Which** patterns are mandatory depends on the **assurance profile** (§6.5.2)—not every deployment needs every control on day one.

| Pattern | Intent |
|---------|--------|
| **Lexical–execution boundary** | No tool, spawn, or OWM write occurs without passing P4 validation after P0 compile/render |
| **Deterministic policy engine** | Validation is code + schema, not an optional “LLM judge” on the hot path |
| **OWM provenance** | User or orchestrator **constraints** are distinguishable from P0 **hypotheses** at commit time |
| **Signed competence map** | Runtime actions must map to a pre-audited **CompetenceProgram** template or signature |
| **Zero-spawn topology** | Subagent / worker creation is not exposed as a callable primitive from P0’s program surface |
| **Recursion ceiling** | `max_depth = 0` (or policy-defined) for child runs during a gated audit window |

**P4 is not required to be a second generative model.** Rules engines, Open Policy Agent, capability systems, and typed orchestrators satisfy the assurance plane.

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
| **Provenance tag** | `user` \| `orchestrator` \| `tool` \| `model_hypothesis` on fields eligible for promotion to constraints |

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

### 5.6 Drift mitigation and write governance

**Agent drift** often begins when unverified model text is **committed** to OWM and treated as ground truth on the next turn. ECAN mitigations:

- **Projection slice:** Only checkpoint fields marked `user`, `orchestrator`, or merged `tool` facts are projected into P0’s compile context by default; `model_hypothesis` entries may be shown as *tentative* or withheld until P4 promotes them.
- **Commit audit:** P4 rejects or downgrades writes that elevate hypotheses to constraints without an explicit promotion rule or user ack.
- **Optional read-only window:** During high-assurance audit phases, P0 may receive OWM **read** but not direct **write** keys; commits flow only through orchestrator merge after P4.

**Energy note:** Smaller, provenance-filtered OWM projections also reduce **prompt tokens**, reinforcing NCP-E.

---

## 6. CCP — Competence Compiler Pattern

### 6.1 Phases

| Phase | Owner | Output |
|-------|--------|--------|
| **Compile** | P0 | **CompetenceProgram** (structured plan, not user prose) |
| **Audit (pre-exec)** | P4 | Validate program schema, tools, scope, signatures; **drop** on failure |
| **Execute** | Orchestrator + P1 + P2 + P3 | Evidence pack, tools, checkpoints |
| **Render** | P0 | Answer streamed with **frozen** evidence |
| **Audit (pre-commit)** | P4 | Validate OWM delta, provenance, plane manifest |
| **Commit** | Orchestrator + P3 | OWM updates if audit passed |

### 6.2 CompetenceProgram (conceptual fields)

- `intent` — answer, how_to, tool_task, clarify, …
- `subquestions[]` — optional decomposition
- `retrieve` — scope, queries, k, filters
- `tools[]` — procedural calls with rationale
- `memory` — OWM read/write keys and merge strategy
- `confidence` — self-report plus orchestrator gates
- `render` — style hints (orthogonal to persona config)

Pre-exec **audit** validates size, allowed tools, dataset scope, competence signature, and security policy. Failed audits **do not** invoke P2; orchestrator may re-compile, narrow retrieval, or hand off to human.

### 6.3 Turn sequence

![CCP turn sequence across User, Orchestrator, P0–P2, and OWM](figures/fig-02-ccp-sequence.png)

*Figure 2 — CCP per-turn sequence (source: `figures/fig-02-ccp-sequence.mmd`).*

### 6.4 Versus single-shot chat

**Single-shot:** full history + RAG + one completion.  
**CCP:** plan → audit → bind evidence → answer → audit → persist state. P0 specializes in **structure and language**, not retaining the entire project in KV cache.

### 6.5 Audit phase (P4) — what it is

**Audit** is not a second LLM pass. It is **orchestrator code on P4** that runs at two fixed points in every CCP turn:

| When | Question P4 answers |
|------|---------------------|
| **Pre-execute** (after Compile) | May this **CompetenceProgram** and its tool list run at all? |
| **Pre-commit** (after Render) | May this **OWM delta** be persisted as state for the next turn? |

If audit fails, the turn **fails closed**: no P2 side effects on pre-exec failure; no durable OWM promotion on pre-commit failure. The orchestrator may retry compile, narrow scope, or escalate to a human—same as other P4 Gate behaviors (Section 4.3).

Three **mechanisms** implement audit (expandable per profile in §6.5.2):

1. **Program and tool gate (pre-execute):** Schema validation, capability allowlists, dataset scope, and (in stricter profiles) **competence signature** checks. Invalid payloads are **dropped**—not renegotiated in chat with P0.

2. **Memory commit gate (pre-commit):** Provenance rules on checkpoint deltas—blocking model hypotheses from becoming silent “constraints,” enforcing retention, rejecting injection patterns.

3. **Signed competence catalog (optional profile):** Pre-approved **CompetenceProgram** templates indexed by `competence_id`; runtime accepts only mapped programs.

**Lexical QA** (another P0 pass on prose) may coexist but **must not** be the only control that authorizes tools, spawn, or durable OWM writes.

#### 6.5.1 Assurance profiles — what “minimal” vs “high” means

A **profile** is a **named bundle of P4 checks** for a deployment—like choosing a security baseline, not a different architecture. All ECAN-shaped stacks still use the same CCP phases; profiles differ by **which gates are on** and **how strict** they are.

| Profile | Typical use | Pre-execute gate | Pre-commit provenance | Signed competencies | Zero-spawn |
|---------|-------------|------------------|----------------------|---------------------|------------|
| **Baseline** | Dev, trusted users, read-mostly chat | Schema + allowlist **on** | **Off** or lite | **Off** | Optional |
| **Standard** | Production agents with tools | Schema + allowlist **on** | **On** (drift control) | **Off** | **On** if single-agent product |
| **High-assurance** | Untrusted input, regulated, high blast radius | Full gate + signatures | **On** + promotion rules | **On** | **On** |

**Baseline** still counts as ECAN for **efficiency** narratives if OWM/CCP are in use; **assurance claims** (rogue spawn, drift resistance) should name the profile (e.g. “Standard, zero-spawn”) in NCP reporting.

Implementations **declare** their profile in docs and benchmarks. Partial adoption is fine— but do not imply High-assurance properties when running Baseline.

### 6.6 Unauthorized orchestration and subagent spawn

**Capability (can it spawn?):** Subagent creation, background workers, and recursive API fan-out are **orchestrator primitives**. Deployments that forbid spawn expose **no** such operations in the P0 program schema or P2 tool surface—**zero-spawn topology**. P4 rejects programs referencing unknown or disabled orchestration ops.

**Cognitive waste (does it waste tokens planning spawn?):** Even when spawn is blocked, P0 may burn tokens on delegation fantasies. Mitigations:

- **OWM projection:** Omit multi-agent topology, spawn affordances, and internal orchestration jargon from the compile/render slice unless the deployment explicitly enables them.
- **Constrained decode (optional):** During audit-only micro-passes, constrain output to verdict enums or schema fields (pass/fail/flag) so P0 cannot emit tool or spawn syntax in that phase.
- **Runtime ceiling:** Enforce `max_depth = 0` (or policy limit) on child processes/async workers for the audited turn window.

**NCP-E:** Blocked spawn paths and pruned affordances reduce **reasoning trace bloat**; report policy-violation attempts separately in NCP stability metrics.

---

## 7. Evaluation — NCP and NCP-E

### 7.1 Neural Capacity Parity (NCP)

**NCP** asks: on a fixed task battery, how close does **ECAN** come to a **reference** stack, and at what cost in tokens, latency, and energy?

**Rules:**

- Reference tier is a **benchmark instrument**, not a runtime dependency.
- Generative model escalation on the hot path is **non-ECAN** for scoring (report separately if used).
- Scores are **task-defined**: tool success, grounding, multi-step completion—not generic knowledge exams alone.

**Dimensions:** task success, grounding, stability (checkpoint resume), **assurance** (policy violations blocked, drift events), efficiency (NCP-E).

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

**Illustrative 30-turn session (planning toy model):** naive cumulative prompt tokens ~1M vs ECAN-shaped ~180k (with two CCP passes)—order-of **~80%** token reduction in that toy model. If prefill is ~70% of energy, session ε might reach **~50–75%** only if **NCP** shows quality parity. Prefer **§7.4** measured proxy runs for citation.

**Planning average (mixed traffic):** roughly **~30%** energy per useful request when ECAN is applied consistently remains a **hypothesis** for heterogeneous fleets; reference-app runs (§7.4) support workload-specific bands rather than a single certified global ε.

**Workload bands (updated with reference evidence):**

| Workload | Typical ε band | Evidence class |
|----------|----------------|----------------|
| Short single-turn / tiny tools | ~0–15% **gross** (often near shared floor) | Measured proxy (§7.4 todos ladder early turns) |
| Typical agent chat (small tools + growing history) | ~8–35% **gross**; higher on tool-loop layer | Measured proxy (§7.4) |
| Long threads, full history baseline | ~40–70% on **variable slice**; **gross** diluted by system+MCP floor | Planning + paired scripted report |
| Huge paste-in-prompt / opaque tool bodies | ~50–85% on those turns (tool-loop and late pass-1) | Measured proxy (§7.4 max-savings stress) |

**Claims discipline:** Do not assert global datacenter savings without fleet ε measured at stated quality floors. Always publish **gross** and **variable-slice** ε with the quality floor.

### 7.3 Benchmarking practice

1. Script multi-turn golden tasks (10–100 turns).
2. Log `T_in`, `T_out`, `N_pass`, and energy where possible.
3. Ablate: baseline vs OWM-only vs CCP+OWM vs full SPINE.
4. Test multiple model scales to demonstrate ECAN is not small-model-only.
5. Publish hardware, batching, and SLO with results.
6. Prefer **orchestrator CCP compile** for efficiency scoring; score optional P0 compact compile separately.

### 7.4 Reference implementation results (v1.2)

**Source:** Open reference application **Big Brain** ([github.com/mikeballhaus-ambient/big-brain](https://github.com/mikeballhaus-ambient/big-brain)) consuming `@ecan-framework/core` / `@ecan-framework/node` ([github.com/mikeballhaus-ambient/ecan-framework](https://github.com/mikeballhaus-ambient/ecan-framework)).

**Method (token-proxy NCP-E):** Prefill and completion tokens estimated from logged request/response sizes (character÷4 proxy and/or server tokenizer counts where available). **Not** GPU joules. Counterfactual baseline = same companion surface with full chat history and inline tool bodies. ECAN arm = OWM projection + hybrid tool-result offload + **orchestrator** compile (`P0` compact compiler **off**).

**Definitions:**

| Symbol | Definition |
|--------|------------|
| ε_gross | `1 − T_in_ECAN / T_in_baseline` (includes shared system + MCP `tools[]` floor) |
| ε_variable | Same after subtracting `sharedFloorPromptTokens` from both sides |
| Quality floor | Report ε only when paired task success meets the stated floor (here: tool/task success = 1.0 on completed walks) |

**Run A — todos-only savings ladder (wiring; modest gross ε).** Session `e116fffe-51ac-4de7-a72d-6844b015230e` (2026-12-02). Seven scripted turns; Session todos MCP only; assurance **standard**.

| Observation | Result |
|-------------|--------|
| Early turns (little history) | Pass-1 often **≈0%** or slightly **negative** (OWM projection overhead) |
| Later pass-1 (steps 5–7) | **~8–11%** gross (`Δ` ≈ +73…+110 tokens ECAN under baseline) |
| Tool-loop layer (pointer + digest vs inline JSON) | **~15–23%** on mutating hops |
| Quality | Tool mutations succeeded; ladder completed |

**Run B — max-savings stress (fat opaque tools + fat history).** Session `b6f17bfa-4357-4ae2-93c1-0600d1600d7f` (2026-12-02). Filesystem MCP read of a ~12 KiB fixture (opaque offload) plus forced long assistant prose; gates G1–G3 met.

| Observation | Result |
|-------------|--------|
| First fat tool hop | Tool-loop cumulative savings **~73%** (12 kB body → ~215 B pointer) |
| Repeated opaque reads | Tool-loop **~66%** on third hop; pass-1 climbing (**~38%**) |
| Late pass-1 (step 5) | **ε_gross ≈ 0.59** (844 vs 2052 prompt tokens, `Δ` = 1208); ECAN **2** messages vs baseline **10** |
| Quality | Required tools invoked; no full-file dump into OWM projection |

**Run C — paired scripted NCP report shape (arm `a` vs `ecan`).** Reference artifact in the Big Brain repo (`docs/samples/ncp-reference-run.json`): eight-turn long-thread + hybrid offload profile with quality parity **1.0**, session **ε_gross ≈ 0.35**, **ε_variable ≈ 0.62** (token-proxy totals). Use as a **replication template**; replace totals with live `GET /api/v1/ecan/ncp/report` when publishing a new battery.

**Interpretation:**

1. **Shared floor dominates short tabs** — do not cite tiny-tool sessions as proof of large fleet ε.
2. **Opaque offload + OWM** produce the largest measured proxy gains when tool bodies and history are large.
3. The planning **~30%** mixed-traffic average remains a **hypothesis**; Runs A–C show that **workload composition** moves ε across the bands in §7.2.
4. Replication commands and lab settings: Big Brain `docs/ecan-replication.md`, `docs/ncp-benchmark.md`, walkthrough §1.5–§1.6.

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

### 8.1 Reference implementation

The authors maintain **open-source framework packages** ([`@ecan-framework/core`](https://www.npmjs.com/package/@ecan-framework/core), [`@ecan-framework/node`](https://www.npmjs.com/package/@ecan-framework/node); [ecan-framework](https://github.com/mikeballhaus-ambient/ecan-framework)) and a **reference application**, [Big Brain](https://github.com/mikeballhaus-ambient/big-brain), implementing ECAN patterns (SPINE, OWM, CCP, P4 audit) for measurement and replication. Canonical links are also recorded on the Zenodo deposit (`10.5281/zenodo.24703888`). The specification does not depend on those codebases; adopters may implement ECAN independently.

---

## 9. Related approaches

| Approach | Relation to ECAN |
|----------|------------------|
| RAG-only agents | P1 without OWM/CCP discipline |
| Dual-model routing | Compatible; excluded from ECAN efficiency claims when used as rescue |
| Long-context models | Compete on tokens; ECAN competes on orchestration |
| Weight distillation | May improve P0; orthogonal to OWM |
| Agent frameworks with memory tools | Partial overlap; ECAN normative **CCP** and **NCP** complete the pattern |
| Prompt-only guardrails / LLM-as-judge | Probabilistic; ECAN prefers **P4 deterministic audit** and capability removal |
| Sandboxed code execution | Complements **P2**; does not replace OWM provenance or competence signing |

---

## 10. Limitations and future work

- **CompetenceProgram** and **OWM checkpoint** JSON Schemas are not finalized.
- **Neural-memory MCP** tool contract remains to be standardized.
- **Threat models** (exfiltration, supply chain, insider) beyond v1.1 structural patterns—implementation-specific.
- **Competence signing** key hierarchy and rotation not standardized.
- **Plane manifest** wire format for audit UX is unspecified.
- **Formal verification** of policies and schemas is out of scope.
- **KV cache reuse** APIs may change the baseline vs ECAN token delta.

---

## 11. Conclusion

ECAN externalizes cognition across **SPINE** planes, persists task state in **OWM**, runs each turn under **CCP** with **P4 audit**, and proves outcomes with **NCP** and **NCP-E**. The pattern targets **less wasted attention**—and therefore **less energy**—while placing **assurance** on deterministic plane boundaries instead of prompt-only guardrails. Measured adoption should report quality, assurance, and efficiency together.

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
| **Audit (P4)** | Deterministic validation before execute and before OWM commit |
| **Provenance tag** | Labels whether OWM data is user, tool, or model hypothesis |
| **Zero-spawn topology** | Orchestration profile that exposes no subagent primitives to P0 |

---

## References

1. Kaack, L. H. et al. Reconciling narratives on environmental impact of LLMs. *Scientific Reports* (2024). https://doi.org/10.1038/s41598-024-76682-6  
2. Samsi, S. et al. The Price of Prompting: Profiling Energy Use in LLM Inference. arXiv:2407.16893 (2024).  
3. Water efficiency and inference energy context in datacenter LLM deployment surveys. arXiv:2412.03716 (2024).

---

## License

Copyright © 2026 **Michael Ballhaus**.

This work is licensed under the **Creative Commons Attribution 4.0 International License** (CC BY 4.0). To view a copy of this license, visit https://creativecommons.org/licenses/by/4.0/.

You may share and adapt this whitepaper with **attribution**. Figures labeled **hypothesis** or **planning-grade** are not certified fleet measurements. **§7.4** reference runs are **token-proxy** results from the open reference application (not GPU joules) and should be cited with method, quality floor, and ε definition (gross vs variable-slice).

**Citation (recommended):**

> Ballhaus, M. (2026). *ECAN: Externalized Cognition Attention Network for Efficient LLM Agents* — Framework Specification v1.2. Ambient Technology Group. Zenodo. https://doi.org/10.5281/zenodo.24703888. CC BY 4.0.

---

## Document revision history

| Version | Date | Summary |
|---------|------|---------|
| 0.x | 2026-11 | Internal drafts (`whitepaper.md` lineage) |
| **1.0** | 2026-11-30 | First published framework specification (CC BY 4.0, figures, PDF; Zenodo) |
| **1.1** | 2026-12-01 | Dual focus: NCP-E + structural guardrails (audit, OWM provenance, profiles) |
| **1.2** | 2026-12-02 | Reference-implementation NCP-E results (§7.4); public package/app links; workload bands tied to measured proxy runs |