# MCP tool argument policy (P4 execute)

**Status:** Shipped for reference/testing · **Config:** ECAN lab `mcpToolArgPolicy` (SQLite `ecan_lab_policy`) · **Seed:** [`config/mcp-tool-arg-policy.strict-testing.json`](../config/mcp-tool-arg-policy.strict-testing.json)

## Purpose

Deterministic **P4** checks on MCP `tools/call` **arguments** before the host invokes the server process — complementary to:

- Tab/program **MCP server allowlists** (pre-turn)
- Tool **name** allowlist + zero-spawn regex (`p4-audit.ts`)

## When it runs

| Condition | Arg audit |
|-----------|-----------|
| `BB_ECAN_REFERENCE=0` | Off |
| ECAN on, `mcpToolArgPolicy.enabled=false` | Off |
| ECAN on, policy enabled | On for seeded presets with rules |

Policy is loaded from **lab settings** (`PATCH /api/v1/ecan/lab`). On API boot, if the lab row exists but has no policy, the API **merges** once from `config/mcp-tool-arg-policy.strict-testing.json` or `data/mcp-tool-arg-policy.json`.

## Rule keys

Rules attach by **signed competence id** (`bb.preset.filesystem.v1`, …) or optional **`rulesByMcpServerId`** override.

| Preset competence | Tool names (typical) | Rule fields |
|-------------------|----------------------|-------------|
| `bb.preset.filesystem.v1` | `read_text_file`, `read_file`, … | `deniedPathGlobs`, optional `allowedPathGlobs` |
| `bb.preset.fetch.v1` | `fetch` | `deniedFetchUrlPatterns`, optional `allowedFetchUrlPatterns` (allowlist enforced when non-empty) |
| `bb.preset.sqlite.v1` | `read_query`, `write_query`, … | `deniedSqlTables`, `deniedSqlPatterns` (regex) |

Glob semantics: `*` = one path segment; `**` = any substring (paths normalized with `/`).

## UX

Blocked calls surface as **tool_error** in chat SSE with policy reason; `p4BlockedCount` increments on the turn manifest (same as spawn blocks).

## Manual walks

[`docs/manual-walkthrough-scenarios.md`](../docs/manual-walkthrough-scenarios.md) §9–§11.

## Tests

- Unit: `apps/api/src/ecan/mcp-tool-arg-audit.test.ts`
- Golden: `scripts/eval/ecan-golden-scenarios.json` (`kind: tool_arg`)