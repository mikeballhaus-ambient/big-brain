/** Placeholders resolved by the API using `DATA_DIR` at seed time. */
export const MCP_SEED_DATA_DIR = "${DATA_DIR}";
export const MCP_SEED_REPO_ROOT = "${REPO_ROOT}";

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

export const DEFAULT_SEEDED_MCP_NEURAL_MEMORY_SERVER_ID =
  "b57a3d41-8c2e-4f9a-b1d0-6e7f8a9b0c1d";

export const DEFAULT_SEEDED_MCP_TODO_SERVER_ID =
  "d68a9e72-3f4b-4c1d-9e2a-1b2c3d4e5f60";

export const DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID =
  "e79b0f83-4c5d-4e2a-b3f1-2c3d4e5f6a7b";

/** Default MCP servers enabled in chat for new tabs (companion + empty session). */
export const DEFAULT_COMPANION_MCP_SERVER_IDS = [
  DEFAULT_SEEDED_MCP_TIME_SERVER_ID,
  DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID,
  DEFAULT_SEEDED_MCP_SQLITE_SERVER_ID,
  DEFAULT_SEEDED_MCP_FETCH_SERVER_ID,
  DEFAULT_SEEDED_MCP_TODO_SERVER_ID,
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

/** Open a delegated sub-tab and return results to the parent session. */
export const DEFAULT_MCP_DELEGATION_SERVER_SEED: McpServerSeedDefinition = {
  id: DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID,
  name: "Session delegation",
  enabled: true,
  transport: "stdio",
  command: "node",
  args: ["${REPO_ROOT}/scripts/mcp-delegation-server.mjs"],
  blurb:
    "Request a child chat tab for a sub-task and report results back—ECAN optional.",
};

/** Session todo list — companion planning (works with ECAN on or off). */
export const DEFAULT_MCP_TODO_SERVER_SEED: McpServerSeedDefinition = {
  id: DEFAULT_SEEDED_MCP_TODO_SERVER_ID,
  name: "Session todos",
  enabled: true,
  transport: "stdio",
  command: "node",
  args: ["${REPO_ROOT}/scripts/mcp-todo-server.mjs"],
  blurb: "Track tasks for this chat tab—list, add, and mark progress.",
};

/** Session memory MCP — checkpoints, todos, ledger (host API facade). */
export const DEFAULT_MCP_NEURAL_MEMORY_SERVER_SEED: McpServerSeedDefinition = {
  id: DEFAULT_SEEDED_MCP_NEURAL_MEMORY_SERVER_ID,
  name: "Neural memory",
  enabled: true,
  transport: "stdio",
  command: "node",
  args: ["${REPO_ROOT}/scripts/mcp-neural-memory-server.mjs"],
  blurb: "Read/write session turn summaries, todos, and event log via the host API.",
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
  DEFAULT_MCP_TODO_SERVER_SEED,
  DEFAULT_MCP_DELEGATION_SERVER_SEED,
  DEFAULT_MCP_NEURAL_MEMORY_SERVER_SEED,
];

export function resolveMcpServerSeedPaths(
  args: string[],
  dataDir: string,
  repoRootPath?: string,
): string[] {
  const normDir = dataDir.replace(/\\/g, "/").replace(/\/$/, "");
  const appDb = `${normDir}/db/big-brain.sqlite`;
  return args.map((a) => {
    let out = a
      .replaceAll(MCP_SEED_DATA_DIR, dataDir)
      .replaceAll(MCP_SEED_APP_DB, appDb);
    if (repoRootPath) {
      out = out.replaceAll(MCP_SEED_REPO_ROOT, repoRootPath);
    }
    return out;
  });
}

export function materializeMcpServerSeed(
  seed: McpServerSeedDefinition,
  dataDir: string,
  repoRootPath?: string,
): Omit<McpServerSeedDefinition, "blurb"> {
  const { blurb: _b, ...rest } = seed;
  return {
    ...rest,
    args: resolveMcpServerSeedPaths(seed.args, dataDir, repoRootPath),
  };
}