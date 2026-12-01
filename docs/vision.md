# Product vision

## One-liner

A **companion app** where users **chat** with an agent and **configure** compound domain knowledge—files and web sources—with an **ingestion copilot** that helps parse and chunk content before indexing.

## Relationship to ECAN (internal framing)

**Big Brain** is the **first reference application** for [**ECAN**](../design/ecan/ecan-framework-specification-v1.1.md) (*Externalized Cognition Attention Network*): orchestration across **SPINE** planes, **OWM**, **CCP**, and measured outcomes via **NCP** / **NCP-E** energy accounting. Implementation map: [`ecan-mapping.md`](ecan-mapping.md).

| Role | Meaning |
|------|---------|
| **ECAN** | The approach and whitepaper — model-size-agnostic efficient agent stacks |
| **Big Brain** | Proving ground — ship ECAN patterns in a real product and **document efficiency gains** (hypothesis ~30% planning average — [`../design/ecan/energy-quantification.md`](../design/ecan/energy-quantification.md)) |

The shipped v1 companion (RAG, MCP, split embed) is the **foundation**. **Phase 1 ECAN reference** (P4 audit, OWM checkpoints, plane manifest) ships behind `BB_ECAN_REFERENCE`. Full **CCP compile pass** remains **v2.0-C** — [`plans/ecan-reference-implementation.md`](../plans/ecan-reference-implementation.md).

## Problems we solve

1. Generic chat models don’t know the user’s private or niche documentation.
2. RAG fails when chunking is wrong; non-technical users can’t tune chunk size and structure alone.
3. Adding more knowledge over time should **compound** (multiple datasets → **one** companion brain), not require retraining from scratch or switching personas.
4. Configuration is always **stepped**: **Acquire → Ingest (RAG) → optional Train** — [`../design/configuration-journey.md`](../design/configuration-journey.md).

## Personas (v1)

| Persona | Need |
|---------|------|
| **Solo professional** | Index internal PDFs, policies, and a few reference URLs; ask questions daily |
| **Builder (you)** | Prove full stack: Vue UI, ingest jobs, provider adapter, eval hooks for portfolio |

## Capabilities by phase

### Phase 1 — Conversational shell

- Chat UI with streaming
- **Runtime** status (embedded LLM + Chroma); model download/verify
- Session history (in-app; optional persistence later)

### Phase 2 — Knowledge without “training”

- Datasets and sources (upload + single URL)
- Deterministic extract → chunk → embed → Chroma collection per dataset
- Singleton companion profile: system prompt + attached `datasetIds[]` (grows over time)
- RAG on every turn when datasets attached

### Phase 3 — Ingestion copilot

- Model suggests **parse profile** (chunk method, web selectors, content type)
- Chunk **preview** and **approve** before commit
- Re-ingest when profile version changes

### Phase 4 — Scale and trust

- Shallow crawl, refresh schedules, ingest job dashboard
- Golden-question eval per dataset
- Multi-workspace / auth (if needed)

### Later — Behavior tuning

- Export chats → SFT JSONL → LoRA in **WSL/Linux worker** (not native Windows TRL) → GGUF import into embedded runtime
- See [`training-and-fine-tune.md`](training-and-fine-tune.md) — Windows stays **inference + RAG**; training is out-of-band

## Explicit non-goals (v1)

- Multi-user SaaS billing
- Training UI that promises full fine-tune on 5 documents
- Arbitrary code execution from fetched pages
- Logged-in web fetch (paywall / cookie auth)

## Success criteria (MVP)

- User can attach **two datasets** (file + URL) to one agent and get **grounded** answers with source labels
- User can run **Suggest parse** on a messy PDF or HTML page and see a **preview** before indexing
- **One command from WSL** (`docker compose up`) starts the full stack — no LM Studio or native Windows services