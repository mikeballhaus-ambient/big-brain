import type { Env } from "../env.js";
import { sqliteDatabaseAbsolutePath } from "../lib/blobs.js";
import { introspectSqliteFile } from "./sqlite-introspect.js";
import {
  getSourceById,
  getSourceSqliteDbStorageKey,
  listSqliteSourcesByDataset,
  updateSqliteSelectedTables,
  updateSqliteStage,
} from "../db/sources.js";

export function runSqliteSourceExtractStage(env: Env, sourceId: string): void {
  const source = getSourceById(sourceId);
  if (!source || source.kind !== "sqlite") {
    throw new Error("Not a SQLite source");
  }
  if (source.sqliteStage === "processed") {
    throw new Error("Source was already processed");
  }
  const dbKey = getSourceSqliteDbStorageKey(sourceId);
  if (!dbKey) {
    throw new Error("SQLite database file missing");
  }
  const abs = sqliteDatabaseAbsolutePath(env.DATA_DIR, dbKey);
  const snapshot = introspectSqliteFile(abs);
  const tableNames = snapshot.tables.map((t) => t.name);
  if (tableNames.length === 0) {
    throw new Error("No user tables found in database");
  }
  updateSqliteSelectedTables(sourceId, tableNames);
  updateSqliteStage(sourceId, "extracted");
}

export function runSqliteProcessBatch(
  _env: Env,
  datasetId: string,
  sourceIds: string[],
): { processedSourceIds: string[] } {
  const unique = [...new Set(sourceIds)];
  const processed: string[] = [];

  for (const sourceId of unique) {
    const source = getSourceById(sourceId);
    if (!source || source.kind !== "sqlite" || source.datasetId !== datasetId) {
      throw new Error(`Invalid SQLite source: ${sourceId}`);
    }
    if (source.sqliteStage !== "extracted") {
      throw new Error(
        `${source.label}: List tables first (stage must be extracted)`,
      );
    }
    const selected = source.sqliteSelectedTables ?? [];
    if (selected.length === 0) {
      throw new Error(`${source.label}: select at least one table`);
    }
  }

  for (const sourceId of unique) {
    updateSqliteStage(sourceId, "processed");
    processed.push(sourceId);
  }

  void listSqliteSourcesByDataset(datasetId);

  return { processedSourceIds: processed };
}