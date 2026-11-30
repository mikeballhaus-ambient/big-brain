#!/usr/bin/env node
/**
 * Idempotent: ensures recommended MCP presets via API (skipped if already present).
 * API also seeds on boot; use when API already ran before uv/npx was installed.
 *
 *   npm run seed:mcp
 */
import { createSeedClient } from "./lib/seed-api.mjs";

const apiBase =
  process.env.SEED_API_BASE ?? process.env.API_BASE ?? "http://127.0.0.1:4101";

async function main() {
  const client = createSeedClient(apiBase);
  const { added } = await client.apiJson(
    "POST",
    "/api/v1/mcp/servers/ensure-defaults",
  );
  if (!added?.length) {
    console.log("Recommended MCP presets already present — skip");
    return;
  }
  console.log("Added MCP presets:", added.join(", "));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});