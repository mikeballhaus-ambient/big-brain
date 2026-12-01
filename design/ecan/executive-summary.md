# ECAN — Executive Summary

**Status:** Optional supplement — not required if you read the Framework Specification v1.0.  
**Purpose:** Short orientation; the canonical published spec is [`ecan-framework-specification-v1.0.md`](ecan-framework-specification-v1.0.md).

---

## 1. The problem in plain language

Large language models are **VRAM-hungry** and **energy-intensive**. Running bigger weights on a consumer GPU is expensive; spilling to system RAM works but is painfully slow. Hardware vendors are improving **inference efficiency** (better quant formats, smaller active footprints, edge-oriented silicon). Software still treats “intelligence” mostly as **one growing context window inside one model**.

For **local, companion-style agents** (long projects, tools, user-approved knowledge), that default breaks down on **small tiers** (e.g. 4B-class chat models):

- Stuffing full chat history into context wastes **tokens, latency, and joules**.
- The model **loses focus** even when tokens technically fit (attention dilution).
- Multi-step work (decisions, todos, tool traces) lives as **unstructured prose** instead of **durable control state**.

**ECAN** is a named approach: treat the small LLM as one **plane** in a stack, not the whole brain. Move **working memory** outside the transformer; **orchestrate** each turn; **measure** honest parity vs larger baselines.

---

## 2. One sentence

**ECAN** externalizes cognition so LLMs **at any size** can run long, tool-backed work **with less wasted context and less energy per useful turn**—when **OWM**, **CCP**, and **SPINE** are used as intended. Savings are **measurable** (see [`energy-quantification.md`](energy-quantification.md)), not guaranteed by naming alone.

---

## 3. How the named pieces relate

Think of **ECAN** as the **system**. **SPINE**, **OWM**, **CCP**, and **NCP** describe **wiring**, **state**, **cycle**, and **proof**:

```mermaid
flowchart TB
  ECAN["ECAN (umbrella)"]
  ECAN --> SPINE["SPINE — P0–P4 wiring"]
  ECAN --> OWM["OWM — P3 memory"]
  ECAN --> CCP["CCP — each turn"]
  ECAN --> NCP["NCP — eval / score"]
```

| Term | Full name | Question it answers |
|------|-----------|---------------------|
| **ECAN** | Externalized Cognition Attention Network | What is the overall approach? |
| **SPINE** | Plane topology **P0–P4** (five competence planes) | What capabilities connect, and in what roles? |
| **OWM** | Offloaded Working Memory | What durable state lives **outside** the GPU between turns? |
| **CCP** | Competence Compiler Pattern | What happens **on each user message**? |
| **NCP** | Neural Capacity Parity | How do we **score** small stack vs reference tier honestly? |

**Important:** OWM, CCP, and NCP are **not** “inside” OWM. They are **roles**. Only **P3 Episodic** in SPINE is where OWM is implemented.

---

## 4. SPINE — five planes (topology)

**SPINE** is the only name for this topology. Planes are indexed **P0→P4**: Lexical, Semantic, Procedural, Episodic, Assurance (Gate). The letters **S-P-I-N-E** map to planes for the mnemonic (see table below); **P0–P4** is the canonical order in schemas and manifests.

| Plane | SPINE letter | Role | Typical runtime (example stack) |
|-------|--------------|------|--------------------------------------|
| **P0** | **I** — Inference / Lexical | Language, tone, structured JSON, final prose | `llm-chat` |
| **P1** | **S** — Semantic | Facts from approved corpora | Chroma / datasets |
| **P2** | **P** — Procedural | Live world: time, APIs, files, DB | MCP tools |
| **P3** | **E** — Episodic | Working memory: checkpoints, todos, ledger | **OWM** store (often partial in legacy chat apps) |
| **P4** | **N** — gover**N**ance / Gate | Policy & assurance (retry CCP, human handoff, validators) — **not** “swap to a bigger LLM” in the ECAN story | API/orchestrator (no second chat model in ECAN profile) |

```text
        User
          │
          ▼
    ┌───────────┐     P1 Semantic ──► RAG / datasets
    │  API      │     P2 Procedural ─► MCP tools
    │ orchestr. │◄──► P3 Episodic ───► OWM store
    └─────┬─────┘     P0 Lexical ────► small LLM
          │           P4 Gate ─────► policy (retry / clarify / human)
          ▼
        User reply
```

### P4 philosophy — avoid the “sign of defeat”

If **P4** means *load a larger generative model when the small one struggles*, the narrative collapses: you still pay VRAM, joules, and honesty (“we were a small-model solution” becomes false). That is **dual-model routing** — a valid industry pattern, but **not the ECAN bet**.

**ECAN’s win condition:** the **light P0 + OWM + CCP + P1/P2** loop gets task quality **without** a runtime bigger chat checkpoint. **NCP** may use a **reference** tier **offline** to score parity; that model is **not** part of the shipped inference path.

**P4 as Gate (preferred):** non-generative or non-escalation paths when confidence is low:

| P4 action | Still small-model ECAN? |
|-----------|-------------------------|
| Second **CCP** pass (narrower retrieve, more subquestions) | Yes — same P0 |
| **OWM** checkpoint + “clarify with user” | Yes |
| Tool / validator / schema rejection | Yes — API plane |
| **Human** approve continue | Yes |
| Hot-swap to **8B+ chat** for this turn | **No** — counts as legacy routing, not ECAN efficiency |

**P4** is **Assurance / Gate** (not “Arbiter model”). Optional future appendix: *non-ECAN profiles* may allow cloud or local second generative tier — out of scope for the energy story unless NCP scoring excludes those turns.

**Effective capacity** (conceptual, not a marketing score until NCP exists):

```text
EC ≈ value(P0..P4) − waste(long context, hallucination, failed tools)
```

---

## 5. OWM — Offloaded Working Memory

**OWM** is the heart of the “small brain, large project” story.

**What it is**

- **Checkpoints** — compressed snapshots: goals, constraints, decisions, open questions, pointers to sources (not a chat paraphrase).
- **Todos / control plane** — explicit plan state the runtime can show, validate, and resume.
- **Rollup hierarchy** — session → task → subtask so old detail compresses instead of re-entering context.

**What it is not**

- Not weights training.
- Not a replacement for **P1** (approved knowledge still lives in RAG).
- Not “infinite memory” — it is **selective, structured reload**.

**Why it saves energy**

- Shorter prompts each turn: read **thin control state** + **targeted retrieval**, not 32k tokens of narrative history.
- Fewer failed retries: decisions are **committed** once, indexed by id.
- One **small P0** can stay loaded; less temptation to swap to a huge model for “memory.”

---

## 6. CCP — Competence Compiler Pattern (per-turn cycle)

**CCP** makes the small model a **compiler first**, **author second** (typical on small **P0** tiers):

| Phase | Actor | Output |
|-------|--------|--------|
| **Compile** | P0 | **CompetenceProgram** (JSON) — intent, subquestions, retrieve spec, tools, OWM read/write, confidence |
| **Execute** | API + P1 + P2 + P3 | Trusted work: SSRF-safe fetch, RAG, MCP, load/write checkpoints |
| **Render** | P0 | User-facing stream, bound to a **frozen evidence pack** |
| **Commit** | API + P3 | Update OWM (checkpoint / todos) if the task state changed |

```mermaid
sequenceDiagram
  participant U as User
  participant API as Orchestrator
  participant P0 as P0 Lexical
  participant P1 as P1 Semantic
  participant P2 as P2 Procedural
  participant OWM as P3 OWM

  U->>API: message
  API->>P0: compile
  P0->>API: CompetenceProgram
  API->>OWM: read checkpoints
  API->>P1: retrieve
  API->>P2: tools
  API->>P0: render + evidence
  P0->>API: stream reply
  API->>OWM: commit checkpoint
  API->>U: reply + plane manifest
```

**CompetenceProgram** (sketch — schema TBD): `intent`, `subquestions[]`, `retrieve`, `tools[]`, `memory`, `confidence`, `render`.

Many products today are closer to: RAG once → one completion (+ MCP loop). **CCP** is the documented target pattern.

---

## 7. NCP — Neural Capacity Parity (measurement)

**NCP** is how ECAN stays **honest**:

- Same **golden tasks** (RAG, tools, multi-step scenarios) run on **light + ECAN** vs a **reference tier** (e.g. balanced chat).
- Score reflects **outcomes**, not parameter count (“0.82 parity” means something definitional in the eval suite).
- Optional: **energy / token / latency** telemetry alongside quality.

NCP does **not** run inside chat; it is **benchmark + product telemetry** to justify claims for local, efficient stacks.

---

## 8. Who this is for

ECAN applies wherever an LLM must sustain **agency** over long work: companions, edge devices, offline assistants, datacenter agents. See [`whitepaper.md`](whitepaper.md) §8 for a generic **companion stack** mapping. Product-specific implementation notes belong outside this folder.

**OWM backends:** API, MCP neural-memory, hybrid, and more — see [`owm-storage-options.md`](owm-storage-options.md).

---

## 9. What we are not claiming

| Claim | Stance |
|-------|--------|
| New transformer architecture | **No** — orchestration + memory protocol |
| 4B equals 70B on raw benchmarks | **No** |
| Beats hardware efficiency gains from silicon alone | **No** — complementary |
| Replaces user-approved ingest / SSRF safety | **No** — API remains trusted executor |

---

## 10. Glossary (quick reference)

| Term | Meaning |
|------|---------|
| **ECAN** | Umbrella framework |
| **SPINE** | Five-plane topology **P0–P4**: Lexical, Semantic, Procedural, Episodic, Assurance (Gate) |
| **OWM** | Offloaded Working Memory (P3 implementation) |
| **CCP** | Competence Compiler Pattern (compile → execute → render → commit) |
| **NCP** | Neural Capacity Parity (evaluation) |
| **CompetenceProgram** | Structured plan JSON emitted in CCP compile phase |
| **Plane manifest** | Per-turn audit of which planes contributed (product UX) |

---

## 11. Related docs

- [`whitepaper.md`](whitepaper.md) — full framework (draft v1)
- [`owm-storage-options.md`](owm-storage-options.md) — OWM backend catalog
- [`colleague-review.md`](colleague-review.md) — feedback packet
- [`energy-quantification.md`](energy-quantification.md) — NCP-E methodology

---

*Executive summary — paired with whitepaper v1; `design/ecan/` is documentation-only.*