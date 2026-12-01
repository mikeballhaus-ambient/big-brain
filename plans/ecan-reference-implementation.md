# ECAN reference implementation — Big Brain

**Goal:** Big Brain is the **replicable reference app** for [ECAN v1.1](../design/ecan/ecan-framework-specification-v1.1.md): SPINE, OWM, CCP, P4 audit, and NCP/NCP-E measurement — **spec-faithful end to end** before any public repo / Zenodo Repository URL update.

**Order constraint:** **Publishing is the last phase.** Do not treat “public GitHub + Zenodo repo link” as a prerequisite for implementation work.

**Traceability:** [`docs/ecan-mapping.md`](../docs/ecan-mapping.md) (code ↔ spec) · [`design/llm-prompt-jargon-audit.md`](../design/llm-prompt-jargon-audit.md) (model-facing text)

---

## Shipped foundations (keep green)

- [x] CCP hot path: compile → pre-exec audit → execute (P1/P2) → render → pre-commit audit → commit (P3)
- [x] `PlaneManifest` on chat `done`; P4 tool + spawn gate; OWM checkpoints / todos / ledger
- [x] OWM prompt projection (arms B / ECAN) vs full-history baseline (arm C / A off)
- [x] In-band **turn memory** per completion (no extra LLM); replay on projection; engineer UI toggle
- [x] P0 optional compile (`BB_COMPACT_COMPILER`); orchestrator fallback
- [x] Signed competence catalog (MCP + dataset + program template kinds)
- [x] High-assurance profile: catalog filter, stricter OWM pre-commit
- [x] NCP bench arms A/B/C/ECAN; `eval:ecan` + `eval:ncp`; ECAN lab + APIs
- [x] Delegation (companion + ECAN HA child template); sub-agent policy
- [x] Chat ECAN indicators (savings + audit risk v1.1)

---

## Spec § cross-check — what “solid reference” still needs

Normative source: **§5 OWM**, **§6 CCP/P4**, **§7 NCP**, **§8.1 reference app**.

| Spec expectation | Reference status | Gap to close |
|------------------|------------------|--------------|
| **§5.2** Checkpoint + todo + ledger | **Shipped** | — |
| **§5.2 Rollup** (child / long-thread compaction) | **Missing** | Hierarchical rollup or periodic merge so projection stays bounded on 50+ turns |
| **§5.6** Projection slice: promote only `user` / `orchestrator` / vetted `tool`; `model_hypothesis` **tentative** or gated | **Partial** | episodic replay is often `model_hypothesis`; implement **promotion rules** + optional *tentative* label in projection; HA blocks already partial in [`owm-commit-audit.ts`](../apps/api/src/ecan/owm-commit-audit.ts) |
| **§5.6** Pre-commit rejects hypothesis → constraint without promotion | **Partial** | Extend audit for episodic + competence fields; document per profile |
| **§5.6** HA read-only OWM keys for P0 (commits via orchestrator only) | **Not done** | Optional: strip direct write affordances from program schema in HA |
| **§6.5** Pre-exec fail-closed; no P2 on bad program | **Shipped** | — |
| **§6.5** Signed **program templates** clamp whole turn (HA) | **Partial** | v2 catalog exists; **[`ecan-competence-catalog-v2.md`](ecan-competence-catalog-v2.md) v2.3** companion assurance bundle + lab Catalog UX for reviewers |
| **§6.5** Profile declared in benchmarks | **Partial** | Ensure NCP report + live tasks always record `assuranceProfile` + arm |
| **§6.6** Zero-spawn + OWM projection without spawn affordances | **Shipped** | Keep `eval:ecan` spawn cases green |
| **§7** NCP dimensions: success, grounding, **stability**, **assurance**, NCP-E | **Partial** | Expand task battery: checkpoint resume, drift/oracle, blocked-spawn counters in report |
| **§7.3** Scripted 10–100 turn goldens; ablations A vs B vs C vs ECAN | **Partial** | `eval:ncp --live` manual; add CI-friendly scripted multiturn + published sample report JSON |
| **§7.2** Quality **paired** with ε (never efficiency alone) | **Partial** | Document + automate min quality floor on parity runs ([`ncp-quality-judging.md`](../design/ncp-quality-judging.md) layer 1–3) |
| **Episodic discipline** (in-band turn memory) | **Shipped** | Add eval: **memory marker** or fallback rate; tune prompt per model tier |
| **Turn trace / offload UX** | **Partial** | Todo delta + ledger slice on manifest ([`ecan-offloaded-cognition-ux.md`](../design/ecan-offloaded-cognition-ux.md)) |

---

## Completion path (before publish)

Work in this order. Each phase should update `docs/ecan-mapping.md` coverage list and add or extend `eval:ecan` / `eval:ncp` where applicable.

### Phase A — OWM governance (spec §5.6) — **shipped**

- [x] `owm-projection-policy.ts` — tentative / withhold / trusted; projection block builder
- [x] HA pre-commit: in-band episodic required; ledger `commit_blocked`
- [x] Rollup in projection when &gt; ~24 turns (`rolled up` segment)
- [x] Persistent rollup rows in SQLite + `GET .../rollups`

### Phase B — Assurance data (spec §6.5–6.6) — **mostly shipped**

- [x] Lab `assuranceProgramTemplateId` schema; catalog UI tabs (MCP / datasets / templates)
- [x] [`docs/ops-competence-catalog-signing.md`](../docs/ops-competence-catalog-signing.md)
- [x] `ecan_turn_metrics.ncp_bench_arm` + report export
- [x] Wire `assuranceProgramTemplateId` into compile clamp (lab UI field)

### Phase C — NCP evidence (spec §7) — **partial**

- [x] [`docs/samples/ncp-reference-run.json`](../docs/samples/ncp-reference-run.json)
- [x] [`docs/ecan-replication.md`](../docs/ecan-replication.md)
- [x] Multiturn unit (`owm-checkpoint-monotonic` in `eval:ncp`; live multiturn task retained)
- [ ] Maintainer live parity checklist in CI (self-hosted)

### Phase D — Episodic + projection hardening — **shipped**

- [x] `eval:ecan` → `episodic-in-band-parse`, `owm-projection-governance`
- [x] [`llm-prompt-jargon-audit.md`](../design/llm-prompt-jargon-audit.md)

### Phase E — Trace UX — **partial**

- [x] `owmCommit.episodicProjection` on manifest + cognition panel
- [x] `ledgerEventsThisTurn` on commit summary (existing)
- [x] Lab Sessions rollup count on checkpoints tab

### Phase F — Publish (last) — **not started**

- [x] README + replication doc (no public URL yet)
- [ ] Public git remote
- [ ] Zenodo **Repository URL** update

### LLM judge (risk-gated, not P4)

- [x] [`design/ncp-llm-judge-gate.md`](../design/ncp-llm-judge-gate.md) — `BB_ECAN_LLM_JUDGE_MIN_RISK=medium|high`
- [x] Post-turn async review → ledger (never blocks chat)
- [x] NCP report `llmJudge` summary + `planeManifest.llmJudgePriorTurn`

**Still optional / post-publish:** fleet wall-power *E*, vector episodic index (§5.4).

---

## Legacy checklist (original phases — done)

<details>
<summary>Phases 1–4 + 3b (collapsed)</summary>

- Phase 1 — manifest, P4, OWM checkpoints, env flag
- Phase 2 — CompetenceProgram, P0 compile
- Phase 3 — NCP-E metrics, eval:ecan
- Phase 4 — provenanceByField, signed catalog
- Phase 3b — NCP arms A/B/C, projection, eval:ncp

</details>

---

## Links

| Doc | Role |
|-----|------|
| [`design/ecan/ecan-framework-specification-v1.1.md`](../design/ecan/ecan-framework-specification-v1.1.md) | Normative framework |
| [`docs/ecan-mapping.md`](../docs/ecan-mapping.md) | Code ↔ spec |
| [`docs/ncp-benchmark.md`](../docs/ncp-benchmark.md) | Arms + parity |
| [`plans/ecan-p3-neural-memory.md`](ecan-p3-neural-memory.md) | P3 todos / ledger / MCP |
| [`plans/ecan-competence-catalog-v2.md`](ecan-competence-catalog-v2.md) | Catalog v2 remainder |
| [`docs/local-ecan-testing.md`](../docs/local-ecan-testing.md) | Local verification |