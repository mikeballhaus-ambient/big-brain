# Product v2.0 — planning

**Status:** **Planning** — requirements open for discussion. No v2 implementation until each track’s design doc is finalized and linked from [`../docs/roadmap.md`](../docs/roadmap.md).

**v1 baseline:** [`../docs/roadmap.md`](../docs/roadmap.md) (shipped).

**Product frame:** Big Brain is the **ECAN reference application** — v2.0-C is the primary track for turning [`../design/ecan/whitepaper.md`](../design/ecan/whitepaper.md) into measured product behavior.

## Tracks

| ID | Theme | Design stub | Intent (draft) |
|----|--------|-------------|----------------|
| **v2.0-A** | Example **domain knowledge** datasets in seeding | [`../design/v2-sample-datasets.md`](../design/v2-sample-datasets.md) | More curated sample packs (domains, sizes, eval markers) so new clones demo compound brains beyond guide + books |
| **v2.0-B** | Example **personalities (voices)** | [`../design/v2-personality-presets.md`](../design/v2-personality-presets.md) | Additional preset voices + seed wiring (prompt-only and/or optional LoRA), gallery UX |
| **v2.0-C** | **ECAN / compact intelligence** — OWM, CCP, NCP-E | [`../design/v2-compact-intelligence.md`](../design/v2-compact-intelligence.md), [`../design/ecan/`](../design/ecan/README.md) | Implement ECAN patterns on the embedded stack; document viability and efficiency vs baseline |

## Cross-cutting rules

1. **Design first** — finalize stub → update `docs/` + `design/` before code (per [`AGENTS.md`](../AGENTS.md)).
2. **Additive** — v2 must not break v1 data dirs, manifest, or default `seed:samples` without migration notes.
3. **Embedded stack** — still Compose + dev container; no return to host LM Studio.
4. **RAG remains source of facts** — voices and compact-intelligence change *how* the model speaks and reasons on context, not what is stored in Chroma.

## Open program questions (all tracks)

- **Release shape:** one v2.0 tag vs ship A/B/C independently behind flags?
- **Seeding:** extend `seed:samples` vs new `seed:v2-demo` profile?
- **Disk / VRAM budget** for extra fixtures and model artifacts?
- **Eval:** golden questions per new dataset / voice?

## Next step (human + agent)

Review each stub’s **Open questions** and fill **Requirements (TBD)** sections; then promote accepted text into locked acceptance criteria in the same file.