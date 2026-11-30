/** Placeholders resolved by the API using `DATA_DIR` at seed time. */
export const MCP_SEED_DATA_DIR = "${DATA_DIR}";

/** Unpinned `npx` can resolve a cached 1.x that treats `--read-only` as a directory path. */
export const MCP_FILESYSTEM_NPX_PACKAGE =
  "@modelcontextprotocol/server-filesystem@2.3.0";
export const MCP_SEED_APP_DB = "${APP_DB}";

/** Stable id for the default seeded Time MCP server (demo / new workspaces). */
export const DEFAULT_SEEDED_MCP_TIME_SERVER_ID =
  "f47ac10b-58cc-4372-a567-0e02b2c3d479";

export const DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID =
  "8f14e45f-ceea-467f-a0fc-138e5909910a";

export const DEFAULT_SEEDED_MCP_SQLITE_SERVER_ID =
  "9f24e55f-ceea-467f-a0fc-138e5909911b";

export const DEFAULT_SEEDED_MCP_FETCH_SERVER_ID =
  "af34e65f-ceea-467f-a0fc-138e5909912c";

/** Default MCP servers enabled in chat for new tabs (companion + empty session). */
export const DEFAULT_COMPANION_MCP_SERVER_IDS = [
  DEFAULT_SEEDED_MCP_TIME_SERVER_ID,
  DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID,
  DEFAULT_SEEDED_MCP_SQLITE_SERVER_ID,
  DEFAULT_SEEDED_MCP_FETCH_SERVER_ID,
] as const;

export type McpServerSeedDefinition = {
  id: string;
  name: string;
  enabled: boolean;
  transport: "stdio";
  command: string;
  args: string[];
  /** Short UI hint (not persisted on `McpServerConfig`). */
  blurb?: string;
};

/** Official MCP time server — `uvx mcp-server-time` (IANA timezones). */
export const DEFAULT_MCP_TIME_SERVER_SEED: McpServerSeedDefinition = {
  id: DEFAULT_SEEDED_MCP_TIME_SERVER_ID,
  name: "Time",
  enabled: true,
  transport: "stdio",
  command: "uvx",
  args: ["mcp-server-time"],
  blurb: "Live clock and timezones (smoke test for tools).",
};

/** Read-only view of Big Brain `DATA_DIR` (datasets, blobs, models paths). */
export const DEFAULT_MCP_FILESYSTEM_SERVER_SEED: McpServerSeedDefinition = {
  id: DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID,
  name: "Filesystem (data, read-only)",
  enabled: true,
  transport: "stdio",
  command: "npx",
  args: [
    "-y",
    MCP_FILESYSTEM_NPX_PACKAGE,
    MCP_SEED_DATA_DIR,
    "--read-only",
  ],
  blurb:
    "Inspect files under your data folder; suggest ingest or fixes—does not replace RAG.",
};

/**
 * App metadata DB (`data/db/big-brain.sqlite`) — same Node server as THE-LAB `the-lab-db`
 * (`npx mcp-server-sqlite-npx`, not `uvx mcp-server-sqlite`, which breaks on MCP Python SDK 2.x).
 */
export const DEFAULT_MCP_SQLITE_SERVER_SEED: McpServerSeedDefinition = {
  id: DEFAULT_SEEDED_MCP_SQLITE_SERVER_ID,
  name: "SQLite (app database)",
  enabled: true,
  transport: "stdio",
  command: "npx",
  args: ["-y", "mcp-server-sqlite-npx", MCP_SEED_APP_DB],
  blurb: "Query Big Brain metadata; prefer SELECT unless the user asks to change data.",
};

/** Official fetch MCP — single-page HTTP(S) reads (not Acquire URL ingest). */
export const DEFAULT_MCP_FETCH_SERVER_SEED: McpServerSeedDefinition = {
  id: DEFAULT_SEEDED_MCP_FETCH_SERVER_ID,
  name: "Fetch (web URL)",
  enabled: true,
  transport: "stdio",
  command: "uvx",
  args: ["mcp-server-fetch"],
  blurb: "One-off public URLs; use Acquire for indexed knowledge.",
};

/** Seeded on API boot when each row is missing (by stable id). */
export const RECOMMENDED_MCP_SERVER_SEEDS: McpServerSeedDefinition[] = [
  DEFAULT_MCP_TIME_SERVER_SEED,
  DEFAULT_MCP_FILESYSTEM_SERVER_SEED,
  DEFAULT_MCP_SQLITE_SERVER_SEED,
  DEFAULT_MCP_FETCH_SERVER_SEED,
];

export function resolveMcpServerSeedPaths(
  args: string[],
  dataDir: string,
): string[] {
  const normDir = dataDir.replace(/\\/g, "/").replace(/\/$/, "");
  const appDb = `${normDir}/db/big-brain.sqlite`;
  return args.map((a) =>
    a
      .replaceAll(MCP_SEED_DATA_DIR, dataDir)
      .replaceAll(MCP_SEED_APP_DB, appDb),
  );
}

export function materializeMcpServerSeed(
  seed: McpServerSeedDefinition,
  dataDir: string,
): Omit<McpServerSeedDefinition, "blurb"> {
  const { blurb: _b, ...rest } = seed;
  return {
    ...rest,
    args: resolveMcpServerSeedPaths(seed.args, dataDir),
  };
}