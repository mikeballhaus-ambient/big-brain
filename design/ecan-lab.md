# ECAN lab (in-app testing UI)

**Purpose:** Local, user-facing surface to tune ECAN reference behavior, run NCP benchmarks, and inspect telemetry without editing Compose env on every iteration.

**Not for production defaults:** Set `BB_ECAN_LAB=0` on the API to disable `PATCH/DELETE /api/v1/ecan/lab`; env vars remain authoritative. Navigation hides when both ECAN reference and lab API are off (`GET /api/v1/capabilities` → `ecan.visible`).

## Information architecture

| Sidebar page | Route | Role |
|--------------|-------|------|
| Configuration | `/ecan/configure` | Effective readout + **tabs**: lab overrides, sub-agent policy (SQLite `ecan_lab_policy`) |
| Reports | `/ecan/reports` | NCP-E aggregates and turn table; **chat tab picker** or all tabs; filters; export JSON/CSV |
| Sessions | `/ecan/sessions` | OWM checkpoints — **chat tab picker** only (no UUID paste) |
| Turns | `/ecan/turns` | Turn trace — two-step **chat tab** then **turn**; auto-load trace; empty state when no checkpoints |
| Catalog | `/ecan/catalog` | Tabs: MCP competences, dataset competences, program templates (`?tab=templates`). `/ecan/templates` redirects here. |

Subnav on each page switches between these routes. Page lede copy uses `EcanLabPageIntro` + `bb-page-lede`.

## Configuration merge

1. **Env** — `BB_ECAN_REFERENCE`, `BB_COMPACT_COMPILER`, `BB_ECAN_ASSURANCE_PROFILE`, `BB_NCP_BENCHMARK_MODE`, `BB_ECAN_CHAT_PROMPT_DEBUG`, `BB_ECAN_TOOL_RESULT_OFFLOAD` (see [`docs/local-ecan-testing.md`](../docs/local-ecan-testing.md)).
2. **Lab store** — when `BB_ECAN_LAB=1`, SQLite `ecan_lab_policy` (`EcanLabSettingsSchema` JSON) overrides env per-field (including **chatPromptDebug** and **toolResultOffload** — no API restart).
3. **Effective** — `GET /api/v1/ecan/effective` exposes merged values and `sources.*` (`env` vs `lab`).

`DELETE /api/v1/ecan/lab` clears the SQLite policy row and returns env-only effective config. Legacy `data/ecan-lab.json` is not deleted (optional re-seed if row empty on next boot).

**§1.5 savings preset (UI):** ECAN on · compact compiler **off** · chat prompt debug **on** · tool result offload **hybrid** · NCP arm **ecan**.

## Chat integration

- When `ncpBenchmarkMode` is on and **Apply arm to every chat turn** is off, Chat shows an **NCP benchmark arm** selector (per tab, stored on the session record).
- When **Apply arm to every chat turn** is on, the server applies `defaultNcpBenchArm` and Chat shows a read-only label.
- `POST /api/v1/chat/stream` accepts optional `ncpBenchArm` only when benchmark mode is enabled on the API.

## API summary

| Method | Path |
|--------|------|
| GET | `/api/v1/ecan/effective` |
| GET/PATCH/DELETE | `/api/v1/ecan/lab` |
| GET | `/api/v1/ecan/ncp/report` |
| GET | `/api/v1/ecan/sessions/:sessionId/checkpoints` |
| GET | `/api/v1/ecan/competence-catalog` |
| POST/PATCH/DELETE | `/api/v1/ecan/competence-catalog/mcp-servers` |
| POST/PATCH/DELETE | `/api/v1/ecan/competence-catalog/datasets` |
| POST/PATCH/DELETE | `/api/v1/ecan/competence-catalog/program-templates` (SQLite + HMAC) |
| GET | `/api/v1/capabilities` (includes `ecan.*`) |

## Cognition offload (engineer visibility)

The lab must show **what was offloaded each turn**, not only MCP catalog rows. Target UX: **[`ecan-offloaded-cognition-ux.md`](ecan-offloaded-cognition-ux.md)** — checkpoints (shipped), **todos/ledger** (planned), **neural-memory MCP** (planned), plus Chat + **Turn trace** inspector.

| Page | Offload focus |
|------|----------------|
| Sessions | P3 checkpoint timeline + provenance |
| Catalog | P2 signed tool identities |
| Turn trace | Full CCP trace for one turn (UI shipped) |
| Chat footer / panel (planned) | Same trace inline per assistant message |

## Future (out of lab v1)

- **Turn trace** page + Chat cognition expander (see offload doc)
- OWM **todos** and **ledger** tables + neural-memory MCP preset
- Per-turn `ncpBenchArm` in metrics DB and report filters
- LLM-as-judge orchestration from Reports (see [`ncp-quality-judging.md`](ncp-quality-judging.md))
- Arm comparison charts across sessions