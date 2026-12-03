# ECAN reference — replication

Reproduce NCP-E and assurance signals before citing results. **Publishing the repo is last** — see [`plans/ecan-reference-implementation.md`](../plans/ecan-reference-implementation.md).

## Prerequisites

- Dev container + Compose (`llm-chat`, `llm-embed`, Chroma)
- `BB_ECAN_REFERENCE=1` (default), ECAN lab optional overrides

## Commands (no LLM required)

```bash
npm run build
npm run eval:ecan    # P4, catalog, episodic parse, OWM projection governance
npm run eval:ncp     # arm resolution, OWM vs full-history shrink
npm run eval:rag     # after ingest
```

## Commands (LLM required)

```bash
export BB_NCP_BENCHMARK_MODE=1
npm run dev
npm run eval:ncp -- --live
```

Optional judge (ledger only):

```bash
export BB_ECAN_LLM_JUDGE_MIN_RISK=medium
```

## APIs

- `GET /api/v1/ecan/effective`
- `GET /api/v1/ecan/ncp/report?sessionId=&limit=`
- `GET /api/v1/ecan/sessions/:id/checkpoints`

Sample report shape (arm **a** vs **ecan**, quality floor + gross/variable-slice ε): [`samples/ncp-reference-run.json`](samples/ncp-reference-run.json).

When citing results: report **quality floor** with ε; prefer **variable-slice ε** for history/OWM claims and **gross ε** for end-to-end product prefill (includes shared system+MCP floor). Default CCP compile for efficiency scoring is **orchestrator** — do not enable P0 compact compiler unless measuring that option separately. KV-cache reuse on the inference server can shrink baseline deltas (spec §10).

## Spec map

[`ecan-mapping.md`](ecan-mapping.md) · [`design/ecan/ecan-framework-specification-v1.1.md`](../design/ecan/ecan-framework-specification-v1.1.md) (DOI 10.5281/zenodo.24703888)