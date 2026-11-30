import Database from "better-sqlite3";
import type { Env } from "../env.js";
import { sqliteDatabaseAbsolutePath, writeExtractArtifact } from "../lib/blobs.js";
import {
  getSourceById,
  getSourceExtractStorageKey,
  getSourceSqliteDbStorageKey,
  markSourceExtractReady,
} from "../db/sources.js";

const MAX_ROWS_PER_TABLE = 2_000;

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

function dumpTable(ro: Database.Database, table: string, sourceLabel: string): string {
  const lines: string[] = [
    `## ${sourceLabel} — table \`${table}\``,
    "",
  ];
  const countRow = ro
    .prepare(`SELECT COUNT(*) AS n FROM ${quoteIdent(table)}`)
    .get() as { n: number };
  const total = countRow?.n ?? 0;
  const limit = Math.min(total, MAX_ROWS_PER_TABLE);
  if (total === 0) {
    lines.push("_(empty table)_", "");
    return lines.join("\n");
  }
  if (total > MAX_ROWS_PER_TABLE) {
    lines.push(
      `_(showing first ${MAX_ROWS_PER_TABLE} of ${total} rows)_`,
      "",
    );
  }
  const rows = ro
    .prepare(`SELECT * FROM ${quoteIdent(table)} LIMIT ?`)
    .all(limit) as Record<string, unknown>[];
  const columns =
    rows.length > 0 ? Object.keys(rows[0]!) : [];
  if (columns.length === 0) {
    lines.push("_(no columns)_", "");
    return lines.join("\n");
  }
  lines.push(`| ${columns.join(" | ")} |`);
  lines.push(`| ${columns.map(() => "---").join(" | ")} |`);
  for (const row of rows) {
    const cells = columns.map((c) => {
      const v = row[c];
      if (v === null || v === undefined) return "";
      const s = String(v).replace(/\|/g, "\\|").replace(/\n/g, " ");
      return s.length > 200 ? `${s.slice(0, 197)}…` : s;
    });
    lines.push(`| ${cells.join(" | ")} |`);
  }
  lines.push("");
  return lines.join("\n");
}

export function buildSqliteIngestText(env: Env, sourceId: string): void {
  const source = getSourceById(sourceId);
  if (!source || source.kind !== "sqlite") {
    throw new Error("Not a SQLite source");
  }
  if (source.sqliteStage !== "extracted" && source.sqliteStage !== "processed") {
    throw new Error("List tables and select tables before building ingest text");
  }
  if (source.extractStatus === "ready") {
    throw new Error("Ingest text already built");
  }
  const tables = source.sqliteSelectedTables ?? [];
  if (tables.length === 0) {
    throw new Error("Select at least one table");
  }
  const dbKey = getSourceSqliteDbStorageKey(sourceId);
  if (!dbKey) {
    throw new Error("SQLite database file missing");
  }
  const abs = sqliteDatabaseAbsolutePath(env.DATA_DIR, dbKey);
  const ro = new Database(abs, { readonly: true, fileMustExist: true });
  try {
    const parts: string[] = [
      `# SQLite ingest: ${source.label}`,
      "",
      `Original file: ${source.originalFilename ?? source.label}`,
      "",
    ];
    for (const table of tables) {
      parts.push(dumpTable(ro, table, source.label));
    }
    const body = parts.join("\n");
    const extractKey = writeExtractArtifact(env.DATA_DIR, sourceId, body);
    markSourceExtractReady(sourceId, extractKey);
  } finally {
    ro.close();
  }
}