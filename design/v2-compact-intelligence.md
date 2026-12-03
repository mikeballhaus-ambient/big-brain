# v2.0-C — ECAN in Big Brain (compact intelligence)

**Status:** Planning stub — **Phase 1 reference code landed** (see [`../docs/ecan-mapping.md`](../docs/ecan-mapping.md), [`../plans/ecan-reference-implementation.md`](../plans/ecan-reference-implementation.md)).  
**Framing:** Big Brain is the **ECAN reference app** — this track turns [`ecan/ecan-framework-specification-v1.1.md`](ecan/ecan-framework-specification-v1.1.md) into product behavior and **measured efficiency** ([`ecan/energy-quantification.md`](ecan/energy-quantification.md)).  
**Roadmap:** [`../plans/v2-roadmap.md`](../plans/v2-roadmap.md) · **Tiers:** [`../docs/gpu-model-tiers.md`](../docs/gpu-model-tiers.md), [`../docs/model-stack.md`](../docs/model-stack.md)

**Framework (umbrella):** [`ecan/ecan-framework-specification-v1.1.md`](ecan/ecan-framework-specification-v1.1.md) · [`ecan/executive-summary.md`](ecan/executive-summary.md) — **ECAN**, **SPINE**, **OWM**, **CCP**, **NCP**.

## Problem statement (draft)

Users on **light** VRAM (e.g. Qwen3 4B AWQ) want **balanced/quality-tier** outcomes: longer coherent answers, better tool use, stronger reasoning — without always loading 8B+ weights.

**We do not claim** a 4B checkpoint literally equals an 8B parameter count. v2.0-C is about **effective capability per VRAM GB**: same companion product, better outcomes on the small tier through **architecture + runtime + product**, not magic scaling laws.

## Candidate pillars (discuss — pick 1–2 for v2 MVP)

| Pillar | Idea | Big Brain fit |
|--------|------|----------------|
| **P1 — Compound brain** | Push facts to RAG + tools; shrink what weights must “memorize” | Already v1; v2 formalizes budgets and UX |
| **P2 — Tiered routing** | Light model drafts; escalate to larger model only on trigger (uncertainty, tool failure, user ask) | Needs second model slot or cloud override policy |
| **P3 — Distillation / adapters** | Train small student or LoRA from teacher on *this product’s* chats + tool traces | Reuse train profile; artifacts in `data/` |
| **P4 — Structured memory** | Session / agent summaries, dataset synopses in context | SQLite or prompt cache; context hygiene |
| **P5 — Speculative / cascade** | Draft model + verify model (same or different sizes) | Compose complexity; GPU timing |
| **P6 — MoE or specialized heads** | Smaller active params at inference | Manifest + vLLM support TBD |

**Placeholder name:** **Compact intelligence** — finalized marketing name TBD.

## Goals (draft)

- Define **measurable** “effective capacity” for Big Brain (eval suite + user scenarios)
- Ship at least **one** shipped mechanism on **light** tier (not a whitepaper only)
- Document VRAM/latency tradeoffs in Runtime UI
- Stay honest in UI: which tier is loaded, when escalation happens

## Non-goals (draft)

- Violating user trust (“8B equivalent” labels without criteria)
- In-process training on Windows GPU inside the API
- Breaking v1 single-`llm-chat` default for users who opt out

## Requirements (TBD — finalize in review)

- [ ] Success metrics (eval:rag, tool success rate, context-length errors, user study?)
- [ ] Chosen pillar(s) and explicit rejection of others for v2.0-C scope
- [ ] Manifest changes (`runtime/manifest/models.json`) if second chat model or router
- [ ] Compose / env flags (`BB_COMPACT_*`) and Runtime copy
- [ ] Fallback when escalation model unavailable

## Open questions

1. Is v2.0-C **product-only** (P1+P4: better RAG routing + memory) or **requires new weights** (P3/P5/P6)?
2. Acceptable **latency** cost for dual-model routes on single GPU?
3. Relationship to existing **split embed** — separate concern, or joint VRAM budget doc?
4. Open-source contribution vs internal “Big Brain method” naming?

## Risks

- Dual-model on one GPU → OOM (see embed + chat split lessons)
- Over-long system prompts eating light-tier context
- User confusion if model “changes mid-chat”

## Dependencies

- Chat pipeline, manifest verify, optional train pipeline
- Legal/licensing for any distilled weights shipped to users

## Acceptance criteria (placeholder)

_Will be checklist items after pillar selection and metrics agreed._

---

## Discussion draft — inventing v2.0-C (proposal v0)

**Honest baseline:** Techniques like RAG, tool loops, routing, distillation, MoE, and “small model + big context” are known. v2.0-C should **not** re-label them as breakthrough ML. The inventive bet is a **companion-specific framework**: define **effective capacity** as a measurable sum of cooperating planes, and make the **runtime** (not the user) compile each turn from a small model into a **structured competence program** before the user sees prose.

### Thesis

> On a fixed GPU, **parameter count is the wrong unit**. The companion’s intelligence is  
> **weights × (retrieved knowledge + tools + session memory + orchestration depth)**.  
> v2.0-C names, meters, and optimizes that product.

### Vocabulary (discussion v0 — see [`ecan/executive-summary.md`](ecan/executive-summary.md))

| Name | Meaning |
|------|---------|
| **ECAN** | Umbrella — **E**xternalized **C**ognition **A**ttention **N**etwork |
| **SPINE** | P0–P4 plane topology |
| **OWM** | **O**ffloaded **W**orking **M**emory — P3 checkpoints, todos, ledger |
| **CCP** | **C**ompetence **C**ompiler **P**attern — compile → execute → render → commit |
| **NCP** | **N**eural **C**apacity **P**arity — eval vs reference tier |

“Compact intelligence” remains the **Big Brain v2.0-C** roadmap label; **ECAN** is the broader approach.

### Five competence planes (not five models)

```text
P0 Lexical     — llm-chat weights (tone, glue language, tool JSON)
P1 Semantic    — Chroma / datasets (facts user approved)
P2 Procedural  — MCP tools (live state, time, files, DB)
P3 Episodic    — session + agent memory (summaries, open threads)
P4 Arbiter     — optional escalation (larger model, critic, or human) — off by default in v2 MVP
```

**Effective capacity (EC)** at inference time:

```text
EC = f(P0) + g(P1) + h(P2) + i(P3) - penalty(context waste, hallucination, failed tools)
```

v2.0-C ships **EC metering**, **compiler loop**, and **honest Runtime UI** (“using planes P0+P1+P2 this turn”).

### Core invention (product architecture): Competence Compiler loop

Today v1 does: RAG once → one chat completion (plus MCP loop).  
**CCP v2** splits the turn into **mandatory phases** for the light tier:

```mermaid
sequenceDiagram
  participant U as User
  participant API as API orchestrator
  participant S as P0 small LLM
  participant P1 as Semantic RAG
  participant P2 as MCP

  U->>API: message
  API->>S: compile prompt (capabilities + history)
  S->>API: CompetenceProgram JSON (not user-facing)
  Note over API: validate program (SSRF, dataset ids, budgets)
  API->>P1: retrieve per program
  API->>P2: tools per program
  API->>S: render prompt (evidence pack frozen)
  S->>API: user-facing stream
  opt low confidence
    API->>API: expand program (2nd retrieve) or offer escalation
  end
  API->>U: SSE + plane manifest footer
```

**CompetenceProgram** (working schema — not locked):

- `intent`: answer | how_to | tool_task | clarify — **host-derived** from tab scope (Knowledge + MCP toggles), not P0 LLM output
- `subquestions[]`: optional decomposition
- `retrieve`: datasets, queries, k, focus
- `tools[]`: allowed MCP calls with rationale
- `memory`: read/write episodic keys
- `confidence`: self-reported + heuristic gates
- `render`: style hints (voice plane separate)

The **small model’s job** is to be a **compiler** (cheap JSON + structure); the **API’s job** is to be the **executor** (trusted, SSRF-safe, logged). User sees fluent companion text only after evidence is bound.

This is novel as a **branded, default runtime contract** for companion apps—not as a new attention mechanism inside PyTorch.

### What might be genuinely new (publishable angle)

1. **Plane manifest in UI** — auditable “why this answer had capacity X” (datasets, tools, compiler passes).
2. **NCP score** — **N**eural **C**apacity **P**arity: calibrated score vs a reference tier on the same golden eval (e.g. “light @ NCP 0.82 vs balanced”).
3. **Compiler-before-render** as **default** on light tier only; balanced tier may skip for latency.
4. **Anti-bloat discipline** — penalize EC when system prompt duplicates plane content (metrics drive prompt engineering).

### v2.0-C MVP options (pick one spine)

| Option | Ship | VRAM | Risk |
|--------|------|------|------|
| **C-MVP1** | CompetenceProgram + 2-pass chat on light only | Single 4B | Schema reliability; +latency |
| **C-MVP2** | EC footer + retrieval/program logging only (no 2nd pass yet) | Unchanged | Less gain; good telemetry |
| **C-MVP3** | P4 arbiter: CPU/heuristic gate + optional swap to balanced weights | 2× model storage or hot-swap | OOM / UX complexity |
| **C-MVP4** | Distilled “compiler head” LoRA on 4B (teach JSON programs) | Train profile | Data + eval cost |

Recommendation for discussion: **C-MVP1 + C-MVP2 telemetry** in parallel (feature-flag `BB_COMPACT_COMPILER=1`).

### Research boundaries (do not promise in v2.0)

- New foundation architecture (custom MoE, new attention)
- Beating scaling laws on raw benchmarks without RAG/tools
- “4B = 70B” marketing

### Open decisions (for Michael — discuss here)

See also [`../plans/v2-roadmap.md`](../plans/v2-roadmap.md) program questions.

1. **Name:** ECAN vs CCP vs your own brand?
2. **MVP spine:** C-MVP1–4 above?
3. **Honesty:** Show NCP in Runtime or internal-only first?
4. **Escalation (P4):** ever load second chat model on single GPU, or cloud-only, or never?
5. **Patent/paper/open-source:** framework spec in repo under `design/ecan/`?

_Update this section when we lock v2.0-C scope._