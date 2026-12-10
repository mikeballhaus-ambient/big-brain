# Offloaded cognition — what engineers should see per turn

**Status:** Design target for ECAN reference app (v2.0-C). Aligns with [ECAN v1.1 §5 P3](ecan/ecan-framework-specification-v1.1.md) and [owm-storage-options.md](ecan/owm-storage-options.md).

**Goal:** Make the **offload pattern obvious** each chat turn: what stayed **out of P0** (working memory, plan state, retrieval evidence, tool results) vs what the model was asked to **render** in language only.

## Cognitive offload map (SPINE)

| Plane | Offloaded artifact | “Thinking” the model must *not* rely on | Big Brain today | Target |
|-------|-------------------|------------------------------------------|-----------------|--------|
| **P0** | Lexical render only | Long transcript as memory | OWM projection or full history (arm-dependent) | Show `promptProjection`, token estimate, message count |
| **P1** | RAG hits / frozen excerpts | Corpus in weights | `CompetenceProgram.retrieve` + Chroma | Show dataset ids, hit count, queries (not full chunks in v1 UI) |
| **P2** | Tool traces | Guessed live state | MCP loop | Show tools called, blocked calls (P4) |
| **P3** | **Checkpoints**, **todos**, **ledger** | Multi-step plan in prose | **Checkpoints only** (API SQLite) | + todos + ledger; optional **neural-memory MCP** |
| **P4** | Policy outcomes | “Please don’t spawn” in prompt | Spawn block, catalog filter, OWM pre-commit | Show audit summary (already in manifest) |

The **MCP competence catalog** is P4/P2 trust for **tool servers**, not the full offload story. **Catalog ≠ cognition inspector.**

## P3 — three episodic structures (spec)

From the framework and [owm-storage-options.md](ecan/owm-storage-options.md):

1. **Checkpoint** — durable snapshot after **commit** (user msg, RAG ids used, tools used, planes, program summary, provenance).
2. **Todo / plan item** — ordered work with status (`pending` / `done` / …); control plane, not chat fluff.
3. **Ledger** — append-only events (tool outcomes, clarifications, human edits).

### Implementation posture

| Backend | Role in Big Brain |
|---------|-------------------|
| **A — Host API (SQLite)** | **Shipped:** checkpoints + todos + ledger; **episodic snapshot** on each ECAN turn ([`ecan-episodic-snapshot.md`](ecan-episodic-snapshot.md)). |
| **B — Neural-memory MCP** | **Not shipped.** Spec tools: `memory_checkpoint_*`, `memory_todo_*`, `memory_ledger_append`. Lets third-party memory products sit on P2 while host keeps auth/SSRF. |
| **E — Hybrid (recommended)** | Host owns **canonical** OWM; neural-memory MCP is a **facade** that calls the same store (or syncs) so engineers can watch MCP traffic *and* SQL in the lab. |

Neural-memory MCP is **not** a replacement for OWM commit on the reference path—it is how **ecosystem** agents observe and mutate episodic state through P2 with the same P4 gates.

## Per-turn engineer view (“Cognition offload trace”)

Each assistant turn should expose a **structured trace** (Chat expandable panel + ECAN lab **Turn trace** / Sessions drill-down), not only a one-line footer.

### Minimum fields (v1 inspector — mostly data we already have)

- **CCP:** `compile → audit → execute → render → audit → commit` (manifest `ccpPhases`).
- **Program:** full `CompetenceProgram` summary or JSON: intent, `retrieve` (enabled, datasets, k, queries), `tools` (server ids), `memory` (session keys).
- **Prompt shaping:** `promptProjection` (`owm` vs `full_history`), `promptMessageCount`, estimated prompt tokens.
- **P1:** `ragHitCount`, dataset ids committed to checkpoint.
- **P2:** tool round count, tool names, P4 allowed/blocked.
- **P3 commit:** checkpoint turn index, `provenanceByField`, link to Sessions table row.
- **NCP-E:** energy proxy, forward passes.

### Next fields (requires P3 schema work)

- **Todos:** list before/after commit; which item advanced this turn.
- **Ledger:** last N events appended this turn.
- **Neural-memory MCP:** whether P3 was touched via MCP vs host API; tool args redacted preview.

### Anti-goal

Do not dump full RAG chunk text in the inspector by default—show **ids, counts, and hashes/ previews** so engineers see **offload** without duplicating P1 payload in the UI.

## Product placement

| Surface | Purpose |
|---------|---------|
| **Chat** — “Cognition offload” on assistant bubble | Per-turn trace for the turn you just ran (when **Chat prompt debug** is off) |
| **Chat** — “Show prompt dump” / “Show OWM projection” | When lab **Chat prompt debug** is on — actual LLM request dump and projected OWM user block (void RunView parity) |
| **ECAN lab → Sessions** | Checkpoint timeline (exists); add todo/ledger columns when stored |
| **ECAN lab → Turn trace** (new) | Pick session + turn index → full trace JSON |
| **ECAN lab → Catalog** | Signed **tool** competences only; link to doc for program/dataset signing |

## Delivery order (suggested)

**Implementation plan (phases P3.1–P3.5):** [`plans/ecan-p3-neural-memory.md`](../plans/ecan-p3-neural-memory.md).

1. **Richer `planeManifest` + SSE** — attach `competenceProgram` detail (retrieve queries, dataset ids, memory keys), `owmCommit` summary `{ turnIndex, committed, blockReason? }`.
2. **Chat inspector UI** — expand manifest into human-readable offload sections.
3. **OWM todos + ledger** — SQLite tables + commit hooks; surface in Sessions.
4. **Neural-memory MCP preset** — stdio server wrapping host OWM tools; register in competence catalog; demo in high-assurance.
5. **Signed program/dataset templates** — [`plans/ecan-competence-catalog-v2.md`](../plans/ecan-competence-catalog-v2.md).

## References

- Code map: [`docs/ecan-mapping.md`](../docs/ecan-mapping.md)
- Lab IA: [`ecan-lab.md`](ecan-lab.md)
- Storage catalog: [`owm-storage-options.md`](ecan/owm-storage-options.md)