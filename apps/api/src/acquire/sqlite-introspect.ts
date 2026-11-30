import Database from "better-sqlite3";
import type { SqliteSchemaSnapshot, SqliteTable } from "@big-brain/shared";

type MasterRow = { name: string; type: string };

type TableInfoRow = {
  name: string;
  type: string;
  notnull: number;
  pk: number;
};

/** Read-only schema snapshot from an on-disk SQLite database file. */
export function introspectSqliteFile(dbPath: string): SqliteSchemaSnapshot {
  const ro = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const tables = ro
      .prepare(
        `SELECT name, type FROM sqlite_master
         WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
         ORDER BY name`,
      )
      .all() as MasterRow[];

    const out: SqliteTable[] = [];
    for (const t of tables) {
      const cols = ro.prepare(`PRAGMA table_info(${quoteIdent(t.name)})`).all() as TableInfoRow[];
      out.push({
        name: t.name,
        columns: cols.map((c) => ({
          name: c.name,
          type: c.type || "TEXT",
          notNull: c.notnull === 1,
          pk: c.pk === 1,
        })),
      });
    }

    return {
      tables: out,
      capturedAt: new Date().toISOString(),
    };
  } finally {
    ro.close();
  }
}

function quoteIdent(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}