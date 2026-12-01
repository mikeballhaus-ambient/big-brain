# ECAN as bolt-on assurance

Big Brain ships **companion features first** (todos, delegation, MCP, chat tabs). **ECAN reference mode** layers deterministic policy on the same APIs and stores—so adopters can run without ECAN and still get a capable agent.

## Pattern

1. **Product surface** — stable routes under `/api/v1/sessions/...`, MCP presets, Chat UI.
2. **Shared storage** — e.g. `owm_todos`, `session_delegations`; ECAN lab reads the same tables when enabled.
3. **Bolt-on gate** — `isEcanReferenceEnabled(env)` toggles P4 tool audit, catalog filter, program templates, stricter mutate rules—not whether the feature exists.

## Examples

| Feature | Companion | ECAN adds |
|---------|-----------|-----------|
| Session todos | `GET/PATCH .../todos`, Todo MCP | Provenance rules in HA; checkpoint todo counts |
| Session delegation | `POST .../delegations`, Delegation MCP | `childProgramTemplateId` + catalog audit in HA |
| Chat tools | Allowlist per tab | High-assurance HMAC MCP rows |

## Docs

- [`session-todos.md`](session-todos.md)
- [`session-delegation.md`](session-delegation.md)
- [`ecan-delegation-mcp.md`](ecan-delegation-mcp.md) — assurance detail for delegation