# Ops — extending the competence catalog

High-assurance mode allows only **HMAC-signed** catalog rows. Bundled presets ship in SQLite (`ecan_competence_catalog`); user MCP servers are **not** auto-signed at runtime.

## Add a bundled MCP server

1. Add row in [`scripts/gen-competence-catalog.mjs`](../scripts/gen-competence-catalog.mjs).
2. `node scripts/gen-competence-catalog.mjs` → updates seed JSON.
3. Re-seed or PATCH catalog via lab / API (dev key: `BB_ECAN_CATALOG_KEY`).
4. `npm run eval:ecan` — catalog cases must pass.

## Add MCP, dataset, or program template

**UI (preferred):** ECAN lab → **Catalog**:

- **MCP competences** — register a Companion MCP server in the catalog (only when not already listed; presets ship signed).
- **Dataset competences** — register a Companion dataset for HA retrieve.
- **Program templates** — display name + template fields.

Persists to SQLite `ecan_competence_catalog` with HMAC (`BB_ECAN_CATALOG_KEY`).

**CLI (bulk / CI):** `scripts/gen-competence-catalog.mjs` for all kinds.

Configuration pickers (sub-agent policy, HA program template) only reference catalog ids — no free text.

## Non-goals

- Runtime signing of arbitrary user MCP configs (separate ops workflow).