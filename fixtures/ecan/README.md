# ECAN savings fixtures

The max-savings walkthrough (§1.6) needs a fat file **under `DATA_DIR`**, because the seeded Filesystem MCP is read-only on `data/` (not `fixtures/`).

```bash
node scripts/seed-ecan-savings-fixture.mjs
```

Creates `data/ecan-savings/max-savings-blob.txt` (~24 KiB). Host MCP results cap at 12k chars; the leftover size still forces a large inline baseline vs an opaque pointer.
