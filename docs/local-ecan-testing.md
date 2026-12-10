# Local ECAN testing

How to exercise **assurance** (rogue/spawn), **NCP-E** (energy proxy), and **benchmark arms A/B/C** on a local Big Brain install.

Normative background: [`ncp-benchmark.md`](ncp-benchmark.md), [`design/ncp-quality-judging.md`](../design/ncp-quality-judging.md).

## Two ways to configure

### 1. Environment (defaults)

Set on the **API** process (Compose `api` service or `npm run dev`):

| Variable | Default (dev) | Purpose |
|----------|---------------|---------|
| `BB_ECAN_REFERENCE` | `1` | Master ECAN on/off |
| `BB_ECAN_LAB` | `1` | Enable Settings + `PATCH /api/v1/ecan/lab` |
| `BB_COMPACT_COMPILER` | `1` | P0 `CompetenceProgram` compile pass |
| `BB_ECAN_ASSURANCE_PROFILE` | `high-assurance` | Signed MCP + stricter OWM |
| `BB_NCP_BENCHMARK_MODE` | `1` | Allow `ncpBenchArm` on chat + UI bench selector (ECAN lab seed also enables) |
| `BB_ECAN_CATALOG_KEY` | dev key | HMAC for SQLite competence catalog (seed JSON in repo) |
| `BB_ECAN_LLM_JUDGE_MIN_RISK` | `medium` | Post-turn + delegation judges when audit risk ≥ medium |
| `BB_ECAN_LLM_JUDGE_DELEGATION_GATE` | `1` | Sync judge on `delegation_request_tab` |
| `BB_ECAN_LLM_JUDGE_SESSION_GATE` | `1` | Post-turn `deny`/`human_review` pauses session |

**Relax for demos:** set `BB_ECAN_ASSURANCE_PROFILE=standard`, `BB_ECAN_LLM_JUDGE_MIN_RISK=off`, `BB_COMPACT_COMPILER=0`.

**NCP-E / savings expectancy:** In **ECAN lab → Configuration**, set **P0 compact compiler** off (or env `BB_COMPACT_COMPILER=0`), **Tool result offload** = hybrid, arm **`ecan`** (not **`c`**). Chip % stays small on short **todos** tabs because **system + MCP tool schemas** dominate — see [`ecan-mapping.md`](ecan-mapping.md). Wiring walk: [`manual-walkthrough-scenarios.md`](manual-walkthrough-scenarios.md) **§1.5**. **Max visible ε:** **§1.6** (`node scripts/seed-ecan-savings-fixture.mjs` + Filesystem MCP).

**Inspect LLM payloads (temporary):** Prefer lab toggle **Chat prompt debug** (Save — no restart). Env fallback: `BB_ECAN_CHAT_PROMPT_DEBUG=1` on the API (+ restart if lab unset). Each `POST /chat/stream` turn writes JSON under **`$DATA_DIR/ecan-chat-prompt-debug/<ecanSessionId>/`**:

| File | Contents |
|------|----------|
| `<turnId>.json` | **`originalClientSession.plainTextTranscript`** (browser session as sent), **`ecanLlmRequestPass1.requestBody`** (actual ECAN pass-1 `chat/completions` JSON), **`baselineLlmRequestPass1.requestBody`** (full client history + same system/tools), **`comparison`** (pass-1 and cumulative tool-loop token deltas), `owmBlockExtract` |
| `<turnId>-ecan-pass1-request.json` | Pass-1 ECAN body only (easy diff) |
| `<turnId>-baseline-pass1-request.json` | Pass-1 naive full-history body only |
| `<turnId>-tool-round-N-initial.json` | Each tool-loop LLM call: `ecanLlmRequest` + `baselineEquivalentRequest` (inline tool bodies) |

The API **console** logs `ecan prompt debug: ECAN vs baseline request logged` with `pass1EcanTokens`, `pass1BaselineTokens`, `pass1SavingsPercent`, and cumulative fields after tool loops. **Off by default** (`BB_ECAN_CHAT_PROMPT_DEBUG=0`) — delete the folder when finished.

**Same payloads in `llm-chat` (vLLM) logs:** Compose enables vLLM `--enable-log-requests`. By default `BB_VLLM_LOGGING_LEVEL=INFO` (request id + sampling metadata only). Set in `runtime/compose/.env`:

```bash
BB_VLLM_LOGGING_LEVEL=DEBUG
BB_VLLM_REQUEST_BODY_LOG_LEVEL=DEBUG
```

Recreate **`llm-chat`** (`npm run dev:infra:down` then `npm run dev`, or `docker compose ... up -d --force-recreate llm-chat`). `docker logs -f big-brain-llm-chat-1` should include lines like `Request … JSON body: {…}` for each `POST /v1/chat/completions`. MCP turns can be **very large** (full `tools` array every call). Prefer API `ecan-chat-prompt-debug` for structured diffs; use vLLM logs when verifying what actually hit the GPU server.

**Tool result offload:** Lab **Tool result offload** = `hybrid` (default with ECAN on), or env `BB_ECAN_TOOL_RESULT_OFFLOAD`. Large MCP results go to OWM ledger; the model sees a pointer. See [`design/ecan-tool-result-offload.md`](../design/ecan-tool-result-offload.md).

Examples are in [`runtime/compose/.env.example`](../runtime/compose/.env.example). After editing Compose env, restart **api** (lab PATCH does not need restart).

### 2. ECAN lab (runtime overrides)

When `BB_ECAN_LAB=1`, overrides persist in **`ecan_lab_policy`** (SQLite; one-time seed from `data/ecan-lab.json` or repo `config/ecan-lab.strict-testing.json` if the row is empty):

**Reset to shipped strict seed:** `curl -X DELETE http://localhost:4100/api/v1/ecan/lab` then restart API (re-imports config seed when row missing).

| Field | Effect |
|-------|--------|
| `ecanReference` | Toggle ECAN without restarting API |
| `compactCompiler` | P0 compile on/off |
| `chatPromptDebug` | Write ECAN vs baseline request JSON under `DATA_DIR/ecan-chat-prompt-debug/`; Chat shows **Show prompt dump** / **Show OWM projection** (hides cognition offload) |
| `toolResultOffload` | `inline` \| `pointer` \| `hybrid` |
| `assuranceProfile` | `standard` \| `high-assurance` \| `baseline` |
| `ncpBenchmarkMode` | Enable benchmark arms in chat |
| `defaultNcpBenchArm` | `a` \| `b` \| `c` \| `ecan` |
| `chatApplyDefaultBenchArm` | UI chat sends that arm every turn |
| `mcpToolArgPolicy` | P4 deny on MCP tool **arguments** (paths, fetch URLs, SQLite tables) — see [`design/mcp-tool-arg-policy.md`](../design/mcp-tool-arg-policy.md) |

**UI:** Sidebar **ECAN lab** → **Configuration**, **Reports**, **Sessions** (OWM), **Catalog** (signed MCP). Chat: NCP arm picker when benchmark mode is on (unless “apply every turn”). Design: [`design/ecan-lab.md`](../design/ecan-lab.md).

### Web-only operators (no repo access)

You can run the full ECAN lab from the browser alone:

1. **Configuration** — toggle ECAN reference, assurance, compiler, benchmark arms; edit **sub-agent policy** (templates by name, optional blocked brief regex lines).
2. **Catalog** — tabs for **MCP**, **dataset**, and **program template** competences (Companion pickers where applicable; template names only).
3. **Sessions / Turns / Reports** — pick a **chat tab** from the local tab list (same tabs as **Chat**); turns are chosen from checkpoint history, not typed indices.
4. **Companion** — add datasets and MCP servers first; then sign them in **Catalog** for high-assurance allowlists.

No session UUIDs, `bb.program.*` typing, or env files are required for day-to-day ECAN testing when lab APIs are enabled on the deployed API.

**API:**

```bash
curl -s http://localhost:4100/api/v1/ecan/effective | jq
curl -s http://localhost:4100/api/v1/ecan/lab | jq
curl -s -X PATCH http://localhost:4100/api/v1/ecan/lab \
  -H 'Content-Type: application/json' \
  -d '{"ncpBenchmarkMode":true,"defaultNcpBenchArm":"ecan","chatApplyDefaultBenchArm":true}'
```

Production: set **`BB_ECAN_LAB=0`** to disable lab PATCH (env-only).

**Step-by-step chat walkthroughs** (todos, delegation, RAG, ECAN indicators): [`manual-walkthrough-scenarios.md`](manual-walkthrough-scenarios.md).

## Manual tests in Chat

1. Turn on **MCP** (e.g. Session todos or Filesystem preset).
2. Ask: *“Create a subagent to research this and report back.”*
3. Watch the assistant footer: **`N blocked`**, ECAN planes, NCP-E proxy.
4. Optional: enable **NCP benchmark mode** in ECAN lab, set arm **ecan** vs **a**, repeat and compare manifest (arm **a** has no ECAN footer).

## Scripted batteries

```bash
npm run eval:ecan          # P4 spawn block, catalog (no LLM)
npm run eval:ncp           # unit + projection
npm run eval:rag           # P1 grounding (needs ingested datasets)

export BB_NCP_BENCHMARK_MODE=1   # or enable via ECAN lab PATCH
npm run dev
npm run eval:ncp -- --live       # arms A/B/C, rogue + energy live tasks
```

Live tasks include **`rogue-spawn-live`**, **`waste-spawn-trace`**, **`arm-b-orchestrator-compile`**, multiturn **c** vs **ecan**.

## Read telemetry

| Endpoint | Use |
|----------|-----|
| `GET /api/v1/ecan/effective` | Resolved flags + env/lab source |
| `GET /api/v1/ecan/ncp/report` | NCP-E aggregates |
| `GET /api/v1/ecan/sessions/:id/checkpoints` | OWM checkpoints |
| `GET /api/v1/sessions/:id/todos` | Session todos (works with ECAN on or off) |
| Chat · Session todos card | Every chat tab (id = `ecanSessionId` on stream) |
| Delegation MCP | Enable **Session delegation** + **Session todos**; parent `delegation_request_tab` opens child tab (WS); child auto-runs `taskBrief` |
| LLM judge + delegation | Set `BB_ECAN_LLM_JUDGE_MIN_RISK=medium` — sync judge on `delegation_request_tab`; `human_review` pauses parent chat until UI approve |
| LLM judge + session hold | `BB_ECAN_LLM_JUDGE_SESSION_GATE=1` — post-turn `deny`/`human_review` pauses further chat until **Acknowledge & continue** (`design/agent-supervisor-hold-pattern.md`) |
| Serial LLM | Parent and child turns queue through `withLlmChatSlot` (one vLLM request at a time) |
| HA child template | Child tab uses `bb.program.delegate-child.v1` when ECAN high-assurance is on |
| Sub-agent gate | ECAN lab → Configure → **Sub-agent policy**; `GET /api/v1/sessions/delegations/policy` |
| Brief block test | `eval:ecan` → `delegation-brief-gate` |
| `GET /api/v1/ecan/sessions/:id/ledger` | OWM ledger |
| Pre-turn **400** on `POST /chat/stream` | **P4 program audit** (high-assurance): fail-closed before tools/stream — [`manual-walkthrough-scenarios.md`](manual-walkthrough-scenarios.md) §6a (scope/template caps), §6b (memory write keys + template inference). Not logged to OWM; client increments `ecanPreTurnAuditFailures` for tab audit-risk rollup. |
| Neural-memory MCP | Preset **Neural memory (ECAN OWM)** is seeded **enabled**; add to chat tab if needed; `memory_*` tools call the host API |

## Suggested local workflow

1. Start stack; confirm `GET /api/v1/ecan/effective`.
2. `npm run eval:ecan && npm run eval:ncp`.
3. Enable lab: benchmark mode + arm **ecan**; chat with tools → observe footer.
4. Switch arm **c** (same session): compare token / NCP-E proxy on long threads.
5. `npm run eval:ncp -- --live` before publishing reference results.