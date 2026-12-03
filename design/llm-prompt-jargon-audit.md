# LLM-facing prompt jargon audit

**Scope:** Text that reaches **chat**, **tool-loop**, **OWM projection**, **P0 compiler**, or **MCP tool schemas** — not engineer UI, manifests, or SQLite.

**Rule:** No ECAN plane names (P0–P4), OWM, CCP, NCP, competence catalog IDs, or internal topology terms unless explained in plain language.

## Chat path (production)

| Source | Status | Notes |
|--------|--------|-------|
| `formatEcanEpisodicTurnInstruction()` | **OK** | “Turn memory” + `TURN_MEMORY_*` markers |
| `ncp-prompt-projection` OWM block | **OK** | “Earlier turns in this conversation” |
| `COMPANION_GLOBAL_BASE_PROMPT` / RAG / MCP blocks | **OK** | Product terms (RAG, MCP, Acquire) are user-facing app names |
| `formatMcpToolsSystemBlock({ compact: true })` | **OK** | Short ECAN/OWM rules; full connector catalog only on companion counterfactual / non-OWM arms |
| Turn memory orchestrator fallback | **Fixed** | Was “P4 blocked”, “OWM commit note” (replayed to model) |
| Tool loop block message | **Fixed** | Was “Blocked by P4 assurance” |
| Tool audit spawn message | **Fixed** | Plain “sub-agent spawn tools disabled” |
| P0 compiler system prompt | **Fixed** | Was “P0 lexical compiler for ECAN” |
| Competence program JSON | **N/A** | Not injected into chat system prompt |
| `planeManifest` / `done` SSE | **N/A** | Not sent back into model context |

## MCP tool schemas (model sees `description`)

| Server | Status | Notes |
|--------|--------|-------|
| `mcp-neural-memory-server.mjs` | **Fixed** | Was “OWM checkpoints for ECAN session” |
| `mcp-todo-server.mjs` | **Fixed** | Was “OWM todos” |
| `mcp-delegation-server.mjs` | **OK** | Companion wording |
| Seed **display name** `Neural memory (ECAN OWM)` | **Fixed** | Renamed for MCP tools list in system prompt |

## Other LLM calls (not main chat agent)

| Call | Jargon risk |
|------|-------------|
| Ingest `suggest-parse` | Low — RAG chunking only |
| Voice dataset copilot / training | Low — tone/SFT |
| P0 compiler user JSON | `ecanSessionId` key — internal but structured; acceptable |

## Intentionally internal (do not send to chat model)

- Manifest `planesActive`, `ccpPhases`, `ncpE`, bench arms
- API 400 bodies (“RAG scope rejected by P4”) — user UI only
- ECAN lab copy, HomeView, session todos card

## Maintenance

When adding system prompts, tool descriptions, or projected user blocks, run:

```bash
rg -n 'P[0-4]|\\bOWM\\b|\\bECAN\\b|CCP|NCP-E|model_hypothesis|zero-spawn' apps/api/src packages/shared/src scripts/mcp-*.mjs --glob '!**/*test*'
```

Review hits for **model-visible** paths only.