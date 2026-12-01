# Plan — Competence catalog v2 (programs + datasets)

**Status:** Implemented (v2 catalog + samples; companion bundle deferred).  
**Why:** Today’s catalog signs **MCP server presets only** (`bb.preset.*.v1`). High-assurance can reject unknown tools but cannot yet express **approved retrieve patterns** or **whole turn shapes** without widening chat allowlists ad hoc.

**Related:** [`design/ecan-offloaded-cognition-ux.md`](../design/ecan-offloaded-cognition-ux.md) § delivery step 5, [`docs/ecan-mapping.md`](../docs/ecan-mapping.md) coverage gaps.

---

## Does this give finer-grained controls?

**Yes**, in layers engineers already care about:

| Layer | Today (v1 catalog) | v2 addition |
|-------|----------------------|-------------|
| **P2 tools** | Allow only listed `mcpServerId` + HMAC `competenceId` per preset | Same; optional **per-tool** competence ids inside a server (future) |
| **P1 retrieve** | Hard allowlist: dataset ids must ⊆ agent scope (`auditCompetenceProgramPreExec`) | **Signed dataset competences**: e.g. `bb.dataset.guide.v1`, `bb.dataset.hr-policy.v1` — retrieve block cannot reference unsigned corpora under high-assurance |
| **Whole turn** | Orchestrator compiles ad hoc `CompetenceProgram` each turn | **Signed program templates**: e.g. `bb.program.answer-with-rag.v1`, `bb.program.tool-task-readonly.v1` — caps `intent`, max tools, memory keys, retrieve `k`, compiler |

Finer grain means **policy is data** (catalog rows + signatures), not only runtime checks scattered in code—easier to review in ECAN lab Catalog and CI goldens.

---

## Catalog v2 shapes (sketch)

Extend [`mcp-competence-catalog.json`](../apps/api/src/ecan/data/mcp-competence-catalog.json) or add `competence-catalog-v2.json` with typed entries:

```json
{
  "version": 2,
  "entries": [
    { "kind": "mcp_server", "mcpServerId": "...", "competenceId": "bb.preset.time.v1", "signature": "..." },
    { "kind": "dataset", "datasetId": "uuid", "competenceId": "bb.dataset.guide.v1", "signature": "..." },
    { "kind": "program_template", "competenceId": "bb.program.answer-with-rag.v1", "template": { "version": 1, "intent": "answer", "retrieve": { "enabled": true, "k": 8 }, "tools": { "enabled": false } }, "signature": "..." }
  ]
}
```

HMAC input: stable canonical string per kind (document in `competence-catalog.ts`).

---

## Runtime hooks

1. **`compileCompetenceProgramForTurn`** — optional `templateId` from lab or companion profile; merge with user message into allowed envelope.
2. **`auditCompetenceProgramPreExec`** (high-assurance):
   - Each `retrieve.datasetIds[]` must have a matching **dataset** catalog entry (or inherit agent attach + signed companion bundle).
   - Compiled program must ⊆ selected **program template** (tools off, k capped, etc.).
3. **ECAN lab → Catalog** — tabs: MCP | Datasets | Program templates; export for ops.
4. **`eval:ecan`** — cases: unsigned dataset blocked; template violation blocked.

---

## Non-goals (v2)

- Signing **user-defined** MCP servers at runtime (separate workflow: admin sign + append row).
- Per-chunk Chroma signing (dataset-level is enough for v2).

---

## Suggested phases

| Phase | Deliverable |
|-------|-------------|
| **v2.1** | Schema + dataset entries for seeded fixtures; audit in high-assurance only |
| **v2.2** | Program templates (2–3 bundled); compile clamp + catalog UI tab |
| **v2.3** | Companion “assurance bundle” field linking template + dataset competences + optional **child** template for delegation ([`ecan-p4-delegation.md`](ecan-p4-delegation.md)) |