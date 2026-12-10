# Big Brain — ECAN reference implementation map

**Normative spec:** [`design/ecan/ecan-framework-specification-v1.1.md`](../design/ecan/ecan-framework-specification-v1.1.md)  
**Assurance profile (v1 code):** **Standard** by default; **high-assurance** optional via env.

## Package layout

| Package | Role |
|---------|------|
| [`@ecan-framework/core`](https://www.npmjs.com/package/@ecan-framework/core) (`^0.2.0`) | Pure types + OWM projection, tool digests/pointers, NCP judge helpers, indicator math (no DB/HTTP) |
| [`@ecan-framework/node`](https://www.npmjs.com/package/@ecan-framework/node) (`^0.2.0`) | SQLite OWM/metrics stores, tool audits, catalog signing (`configureEcanSqlite`) |
| [`@big-brain/shared`](../packages/shared/) | Product Zod schemas + MCP/voice/`bb.*` defaults; **re-exports** `@ecan-framework/core` for compatibility |
| [`apps/api/src/ecan/`](../apps/api/src/ecan/) | Chat/Env glue, **ToolRegistry** + digests, host→OWM todo sync, lab/catalog seed, Fastify routes; thin re-exports of `@ecan-framework/node` |
| [`apps/api/src/session-todos/`](../apps/api/src/session-todos/) | Companion **host checklist SoT** (`companion_session_todos`); mirrored to OWM via `syncOwmTodosFromForeignList` |

**End state:** ECAN framework and Big Brain become **separate GitHub source repos** — Big Brain depends on published `@ecan-framework/*`, not a shared git tree. Roadmap: [`../plans/ecan-package-segregation.md`](../plans/ecan-package-segregation.md).

## SPINE planes in Big Brain

| Plane | Spec role | Big Brain (v2.0-C phase 1–2) |
|-------|-----------|-------------------------------|
| **P0** | Lexical — language, structured programs | `llm-chat` — chat + optional **P0 compile** (`BB_COMPACT_COMPILER=1`) |
| **P1** | Semantic — approved facts | Chroma per dataset; [`retrieveRagHits`](../apps/api/src/rag/retrieve.ts) |
| **P2** | Procedural — environment | MCP tool loop [`chat-tool-loop.ts`](../apps/api/src/mcp/chat-tool-loop.ts) |
| **P3** | Episodic — OWM | SQLite `owm_checkpoints` via [`owm-store.ts`](../apps/api/src/ecan/owm-store.ts) |
| **P4** | Assurance — audit, policy | `auditHostToolInvocation` via [`bb-ecan-bridge.ts`](../apps/api/src/ecan/bb-ecan-bridge.ts) (peer to THE-LAB reference host); presets/helpers in [`p4-audit.ts`](../apps/api/src/ecan/p4-audit.ts); OWM pre-commit in [`owm-commit-audit.ts`](../apps/api/src/ecan/owm-commit-audit.ts) |

## CCP per chat turn (current)

```text
Compile   — orchestrator or P0 (`competence-program.ts`, `p0-compiler.ts`)
Audit     — P4 pre-exec program + per-tool audit in MCP loop
Execute   — RAG + MCP per CompetenceProgram
Commit    — P3 episodic snapshot (in-band on same completion) → checkpoint; replayed on next OWM projection
Render    — streamed assistant text (frozen evidence from retrieve)
Audit     — OWM pre-commit (provenance + high-assurance rules)
Commit    — OWM checkpoint + NCP-E turn row in SQLite
```

**Efficiency scoring default:** CCP **compile is orchestrator** (no extra LLM pass). Optional `BB_COMPACT_COMPILER=1` / lab `compactCompiler` runs a **P0 JSON compile** that increases `forwardPasses` and is scored separately — it is an assurance/structure option, not the NCP-E hot path. Spec “two-pass on smaller context” only wins when compile shrinks render context; Big Brain does not enable P0 compile for ε by default.

## When to expect prompt savings (NCP-E chips)

Measured ε on Big Brain is **conversation + tool-loop deltas over a large shared floor** (system voice, RAG block, MCP rules, OpenAI `tools[]` schemas). Short tabs often look flat even when OWM works.

| Workload (spec §7.2 band) | Chip / debug expectation | Where to look |
|---------------------------|--------------------------|---------------|
| Short single-turn / early tab | ~0–15%; chip may show `~N prompt tok` (≤0% hidden) | Tooltip “at floor”; pass-1 ≈ even |
| Typical agent chat (few tools) | ~15–35% once history + hybrid offload matter | Session ECAN vs BASELINE cumulative; `comparison.toolLoop` |
| Long threads / full-history baseline | ~40–70% on **variable slice** (history/OWM); **gross** % diluted by ~system+MCP floor | Arm `ecan` vs `a`/`c`; `ncpESlices` on manifest |
| Huge paste / fat tool JSON | Large tool-loop delta when `BB_ECAN_TOOL_RESULT_OFFLOAD=hybrid` | Walkthrough **§1.6** (filesystem blob); §1.5 is todos wiring only; debug `tool-round-*-*.json` |

**Gross ε** = `1 − T_in_ECAN / T_in_baseline` with the same companion product surface in the counterfactual. **Variable-slice ε** = same formula after subtracting `sharedFloorPromptTokens` (system + tool schemas) from both sides — use this when quoting whitepaper long-thread toy models.

Local workflow + debug flags: [`local-ecan-testing.md`](local-ecan-testing.md).

## Environment flags

| Variable | Default | Effect |
|----------|---------|--------|
| `BB_ECAN_REFERENCE` | `1` | Plane manifest, P4, OWM, metrics |
| `BB_COMPACT_COMPILER` | `0` | Extra P0 pass emits `CompetenceProgram` (`compiler: p0`); fallback orchestrator — **not** default for ε |
| `BB_ECAN_ASSURANCE_PROFILE` | `standard` | `high-assurance` → signed MCP catalog only; stricter OWM commit |
| `BB_ECAN_CATALOG_KEY` | dev HMAC key | HMAC verify for SQLite `ecan_competence_catalog` (seed: bundled [`competence-catalog.json`](../apps/api/src/ecan/data/competence-catalog.json) or `data/competence-catalog.json`) |
| `BB_ECAN_LAB` | `1` | Settings + `PATCH /api/v1/ecan/lab` → SQLite `ecan_lab_policy` |

## Reference API

| Endpoint | Role |
|----------|------|
| `GET /api/v1/ecan/sessions/:sessionId/checkpoints` | OWM checkpoints |
| `GET/PATCH /api/v1/sessions/:sessionId/todos` | Session todos (companion; ECAN optional) |
| `GET/POST /api/v1/ecan/sessions/:sessionId/ledger` | OWM ledger |
| `GET /api/v1/ecan/sessions/:sessionId/turns/:turnIndex/trace` | Turn trace |
| `GET /api/v1/ecan/ncp/report?sessionId=&limit=` | NCP-E turn metrics + aggregate |
| `GET /api/v1/ecan/competence-catalog` | Signed preset MCP competences (no secrets) |
| `GET /api/v1/ecan/config` | Reference flags for eval (`compactCompiler`, `ncpBenchmarkMode`) |

## UI

| Surface | Behavior |
|---------|----------|
| **ECAN lab** (sidebar) | Configuration, Reports, Sessions, Turn trace, Catalog — see [`design/ecan-lab.md`](../design/ecan-lab.md) |
| **Chat** | Footer: planes, compiler, assurance, `ncpE`; optional per-tab **NCP benchmark arm** when lab benchmark mode is on |
| **Capabilities** | `GET /api/v1/capabilities` → `ecan.visible`, `ecan.labApiEnabled`, `ecan.ncpBenchmarkMode` |

## NCP / NCP-E

Per-turn `energyProxy` on `planeManifest.ncpE`; optional `ncpESlices` (shared floor + gross / variable-slice ε); persisted core metrics in `ecan_turn_metrics`. **`npm run eval:ecan`** (assurance goldens); **`npm run eval:ncp`** (parity arms A/B/C vs ECAN) — [`docs/ncp-benchmark.md`](ncp-benchmark.md). Sample paired report: [`samples/ncp-reference-run.json`](samples/ncp-reference-run.json).

## Coverage gap list (for spec cross-check)

Priority order and publish-last rule: [`../plans/ecan-reference-implementation.md`](../plans/ecan-reference-implementation.md).

- **§5.6** Pre-commit **provenance promotion** for episodic / `model_hypothesis` (partial; HA RAG scope partially enforced).
- **§5.2 Rollup** — projection rollup shipped (`owm-projection-policy`); hierarchical child-session rollup still optional.
- **Signed catalog v2.3** — templates + datasets in runtime; companion **assurance bundle** + lab Catalog UX remain.
- **§7** NCP multiturn battery + reference report artifact (`eval:ncp --live` optional for CI).
- **Delegation** — companion path shipped; ECAN HA bolts on catalog/template ([`design/ecan-bolt-on.md`](../design/ecan-bolt-on.md)).
- **Publish (last)** — public repo + Zenodo Repository URL only after Phases A–E in the reference plan.