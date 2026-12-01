# Big Brain — ECAN reference implementation map

**Normative spec:** [`design/ecan/ecan-framework-specification-v1.1.md`](../design/ecan/ecan-framework-specification-v1.1.md)  
**Assurance profile (v1 code):** **Standard** by default; **high-assurance** optional via env.

## SPINE planes in Big Brain

| Plane | Spec role | Big Brain (v2.0-C phase 1–2) |
|-------|-----------|-------------------------------|
| **P0** | Lexical — language, structured programs | `llm-chat` — chat + optional **P0 compile** (`BB_COMPACT_COMPILER=1`) |
| **P1** | Semantic — approved facts | Chroma per dataset; [`retrieveRagHits`](../apps/api/src/rag/retrieve.ts) |
| **P2** | Procedural — environment | MCP tool loop [`chat-tool-loop.ts`](../apps/api/src/mcp/chat-tool-loop.ts) |
| **P3** | Episodic — OWM | SQLite `owm_checkpoints` via [`owm-store.ts`](../apps/api/src/ecan/owm-store.ts) |
| **P4** | Assurance — audit, policy | [`p4-audit.ts`](../apps/api/src/ecan/p4-audit.ts) before P2; OWM pre-commit in [`owm-commit-audit.ts`](../apps/api/src/ecan/owm-commit-audit.ts) |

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

## Environment flags

| Variable | Default | Effect |
|----------|---------|--------|
| `BB_ECAN_REFERENCE` | `1` | Plane manifest, P4, OWM, metrics |
| `BB_COMPACT_COMPILER` | `0` | Extra P0 pass emits `CompetenceProgram` (`compiler: p0`); fallback orchestrator |
| `BB_ECAN_ASSURANCE_PROFILE` | `standard` | `high-assurance` → signed MCP catalog only; stricter OWM commit |
| `BB_ECAN_CATALOG_KEY` | dev HMAC key | HMAC verify for SQLite `ecan_competence_catalog` (seed: bundled [`competence-catalog.json`](../apps/api/src/ecan/data/competence-catalog.json) or `data/competence-catalog.json`) |
| `BB_ECAN_LAB` | `1` | Settings + `PATCH /api/v1/ecan/lab` → SQLite `ecan_lab_policy` |

Local workflow: [`local-ecan-testing.md`](local-ecan-testing.md).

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

Per-turn `energyProxy` on `planeManifest.ncpE`; persisted in `ecan_turn_metrics`. **`npm run eval:ecan`** (assurance goldens); **`npm run eval:ncp`** (parity arms A/B/C vs ECAN) — [`docs/ncp-benchmark.md`](ncp-benchmark.md).

## Coverage gap list (for spec cross-check)

Priority order and publish-last rule: [`../plans/ecan-reference-implementation.md`](../plans/ecan-reference-implementation.md).

- **§5.6** Pre-commit **provenance promotion** for episodic / `model_hypothesis` (partial; HA RAG scope partially enforced).
- **§5.2 Rollup** — not implemented; long sessions need compaction for honest OWM projection.
- **Signed catalog v2.3** — templates + datasets in runtime; companion **assurance bundle** + lab Catalog UX remain.
- **§7** NCP multiturn battery + reference report artifact (`eval:ncp --live` optional for CI).
- **Delegation** — companion path shipped; ECAN HA bolts on catalog/template ([`design/ecan-bolt-on.md`](../design/ecan-bolt-on.md)).
- **Publish (last)** — public repo + Zenodo Repository URL only after Phases A–E in the reference plan.