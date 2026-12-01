import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { McpServerConfigSchema, type McpServerConfig } from "@big-brain/shared";
import { getDb } from "../db/init.js";

let schemaReady = false;

export function ensureMcpServersSchema(): void {
  if (schemaReady) return;
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS mcp_servers (
      id TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mcp_servers_updated_at ON mcp_servers (updated_at DESC);
  `);
  schemaReady = true;
}

type StoreFile = { servers: McpServerConfig[] };

function legacyStorePath(dataDir: string): string {
  return path.join(dataDir, "mcp-servers.json");
}

/** One-time import from \`data/mcp-servers.json\` when the table is empty. */
export function seedMcpServersFromJson(dataDir: string): boolean {
  ensureMcpServersSchema();
  const db = getDb();
  const count = db
    .prepare(`SELECT COUNT(*) AS n FROM mcp_servers`)
    .get() as { n: number };
  if (count.n > 0) return false;

  const jsonPath = legacyStorePath(dataDir);
  if (!existsSync(jsonPath)) return false;

  try {
    const raw = JSON.parse(readFileSync(jsonPath, "utf8")) as unknown;
    const servers = Array.isArray((raw as StoreFile)?.servers)
      ? (raw as StoreFile).servers
      : [];
    if (servers.length === 0) return false;

    const insert = db.prepare(
      `INSERT INTO mcp_servers (id, config_json, created_at, updated_at)
       VALUES (?, ?, ?, ?)`,
    );
    const now = new Date().toISOString();
    const tx = db.transaction((rows: McpServerConfig[]) => {
      for (const s of rows) {
        const parsed = McpServerConfigSchema.parse(s);
        insert.run(
          parsed.id,
          JSON.stringify(parsed),
          parsed.createdAt ?? now,
          parsed.updatedAt ?? now,
        );
      }
    });
    tx(servers);
    console.log(
      "[big-brain] Seeded mcp_servers from data/mcp-servers.json (SQLite is now source of truth)",
    );
    return true;
  } catch (err) {
    console.warn(
      "[big-brain] mcp-servers.json seed skipped:",
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

export function listMcpServersFromDb(): McpServerConfig[] {
  ensureMcpServersSchema();
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT config_json FROM mcp_servers ORDER BY updated_at DESC, id ASC`,
    )
    .all() as { config_json: string }[];
  return rows.map((r) => McpServerConfigSchema.parse(JSON.parse(r.config_json)));
}

export function replaceAllMcpServersInDb(servers: McpServerConfig[]): void {
  ensureMcpServersSchema();
  const parsed = servers.map((s) => McpServerConfigSchema.parse(s));
  const db = getDb();
  const del = db.prepare(`DELETE FROM mcp_servers`);
  const insert = db.prepare(
    `INSERT INTO mcp_servers (id, config_json, created_at, updated_at)
     VALUES (?, ?, ?, ?)`,
  );
  const tx = db.transaction((rows: McpServerConfig[]) => {
    del.run();
    for (const row of rows) {
      insert.run(
        row.id,
        JSON.stringify(row),
        row.createdAt,
        row.updatedAt,
      );
    }
  });
  tx(parsed);
}

export function upsertMcpServerInDb(server: McpServerConfig): void {
  ensureMcpServersSchema();
  const parsed = McpServerConfigSchema.parse(server);
  getDb()
    .prepare(
      `INSERT INTO mcp_servers (id, config_json, created_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         config_json = excluded.config_json,
         updated_at = excluded.updated_at`,
    )
    .run(
      parsed.id,
      JSON.stringify(parsed),
      parsed.createdAt,
      parsed.updatedAt,
    );
}

export function deleteMcpServerFromDb(id: string): boolean {
  ensureMcpServersSchema();
  const result = getDb().prepare(`DELETE FROM mcp_servers WHERE id = ?`).run(id);
  return result.changes > 0;
}