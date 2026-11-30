import { randomUUID } from "node:crypto";
import {
  type ExtractStatus,
  type Source,
  type SqliteStage,
  SourceSchema,
  SqliteSchemaSnapshotSchema,
  type SqliteSchemaSnapshot,
} from "@big-brain/shared";
import { getDb } from "./init.js";

type SourceRow = {
  id: string;
  dataset_id: string;
  kind: "file" | "url" | "sqlite" | "api" | "feed" | "git";
  label: string;
  mime: string | null;
  bytes: number | null;
  url: string | null;
  final_url: string | null;
  storage_key: string | null;
  extract_status: ExtractStatus;
  extract_error: string | null;
  original_filename: string | null;
  sqlite_schema_json: string | null;
  sqlite_stage: string | null;
  sqlite_selected_tables_json: string | null;
  sqlite_db_storage_key: string | null;
  api_config_json: string | null;
  feed_config_json: string | null;
  git_config_json: string | null;
  created_at: string;
  updated_at: string;
};

const SOURCE_SELECT = `SELECT id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
       extract_status, extract_error, original_filename, sqlite_schema_json, sqlite_stage,
       sqlite_selected_tables_json, sqlite_db_storage_key, api_config_json, feed_config_json, git_config_json, created_at, updated_at`;

function parseSchemaJson(raw: string | null): SqliteSchemaSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = SqliteSchemaSnapshotSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function parseSelectedTables(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === "string" && t.length > 0)
      : [];
  } catch {
    return [];
  }
}

function normalizeSqliteStage(
  kind: SourceRow["kind"],
  stage: string | null,
): SqliteStage | undefined {
  if (kind !== "sqlite") return undefined;
  if (stage === "extracted" || stage === "processed") return stage;
  return "pending";
}

function rowToSource(row: SourceRow): Source {
  return SourceSchema.parse({
    id: row.id,
    datasetId: row.dataset_id,
    kind: row.kind,
    label: row.label,
    mime: row.mime,
    bytes: row.bytes,
    url: row.url,
    finalUrl: row.final_url,
    originalFilename: row.original_filename,
    schemaSnapshot: parseSchemaJson(row.sqlite_schema_json),
    sqliteStage: normalizeSqliteStage(row.kind, row.sqlite_stage),
    sqliteSelectedTables: parseSelectedTables(row.sqlite_selected_tables_json),
    extractStatus: row.extract_status,
    extractError: row.extract_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function listSourcesByDataset(datasetId: string): Source[] {
  const rows = getDb()
    .prepare(`${SOURCE_SELECT} FROM sources WHERE dataset_id = ? ORDER BY created_at DESC`)
    .all(datasetId) as SourceRow[];
  return rows.map(rowToSource);
}

export function listSqliteSourcesByDataset(datasetId: string): Source[] {
  return listSourcesByDataset(datasetId).filter((s) => s.kind === "sqlite");
}

export function getSourceExtractStorageKey(id: string): string | null {
  const row = getDb()
    .prepare(`SELECT storage_key FROM sources WHERE id = ?`)
    .get(id) as { storage_key: string | null } | undefined;
  return row?.storage_key ?? null;
}

export function getSourceSqliteDbStorageKey(id: string): string | null {
  const row = getDb()
    .prepare(
      `SELECT sqlite_db_storage_key, storage_key, kind FROM sources WHERE id = ?`,
    )
    .get(id) as
    | {
        sqlite_db_storage_key: string | null;
        storage_key: string | null;
        kind: string;
      }
    | undefined;
  if (!row || row.kind !== "sqlite") return null;
  if (row.sqlite_db_storage_key) return row.sqlite_db_storage_key;
  const key = row.storage_key ?? "";
  if (key.includes("database")) return key;
  return null;
}

export function getSourceById(id: string): Source | undefined {
  const row = getDb()
    .prepare(`${SOURCE_SELECT} FROM sources WHERE id = ?`)
    .get(id) as SourceRow | undefined;
  return row ? rowToSource(row) : undefined;
}

export function insertGitSource(input: {
  datasetId: string;
  label: string;
  url: string;
  finalUrl: string;
  bytes: number;
  gitConfig: Record<string, unknown>;
}): Source {
  const id = randomUUID();
  const now = new Date().toISOString();
  const configJson = JSON.stringify(input.gitConfig);
  getDb()
    .prepare(
      `INSERT INTO sources (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json, sqlite_stage,
        sqlite_selected_tables_json, sqlite_db_storage_key, api_config_json, feed_config_json,
        git_config_json, created_at, updated_at
      ) VALUES (?, ?, 'git', ?, 'application/zip', ?, ?, ?, NULL, 'pending', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, ?)`,
    )
    .run(
      id,
      input.datasetId,
      input.label,
      input.bytes,
      input.url,
      input.finalUrl,
      configJson,
      now,
      now,
    );
  return getSourceById(id)!;
}

export function insertFeedSource(input: {
  datasetId: string;
  label: string;
  url: string;
  finalUrl: string;
  bytes: number;
  feedConfig: Record<string, unknown>;
}): Source {
  const id = randomUUID();
  const now = new Date().toISOString();
  const configJson = JSON.stringify(input.feedConfig);
  getDb()
    .prepare(
      `INSERT INTO sources (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json, sqlite_stage,
        sqlite_selected_tables_json, sqlite_db_storage_key, api_config_json, feed_config_json,
        git_config_json, created_at, updated_at
      ) VALUES (?, ?, 'feed', ?, 'application/xml', ?, ?, ?, NULL, 'pending', NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, NULL, ?, ?)`,
    )
    .run(
      id,
      input.datasetId,
      input.label,
      input.bytes,
      input.url,
      input.finalUrl,
      configJson,
      now,
      now,
    );
  return getSourceById(id)!;
}

export function insertApiSource(input: {
  datasetId: string;
  label: string;
  url: string;
  finalUrl: string;
  bytes: number;
  apiConfig: Record<string, unknown>;
}): Source {
  const id = randomUUID();
  const now = new Date().toISOString();
  const configJson = JSON.stringify(input.apiConfig);
  getDb()
    .prepare(
      `INSERT INTO sources (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json, sqlite_stage,
        sqlite_selected_tables_json, sqlite_db_storage_key, api_config_json, feed_config_json,
        git_config_json, created_at, updated_at
      ) VALUES (?, ?, 'api', ?, 'application/json', ?, ?, ?, NULL, 'pending', NULL, NULL, NULL, NULL, NULL, NULL, ?, NULL, NULL, ?, ?)`,
    )
    .run(
      id,
      input.datasetId,
      input.label,
      input.bytes,
      input.url,
      input.finalUrl,
      configJson,
      now,
      now,
    );
  return getSourceById(id)!;
}

type InsertFileUrlSourceInput = {
  datasetId: string;
  kind: "file" | "url";
  label: string;
  mime: string | null;
  bytes: number;
  url: string | null;
  finalUrl: string | null;
  originalFilename?: string | null;
};

export function insertSource(input: InsertFileUrlSourceInput): Source {
  const id = randomUUID();
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO sources (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json, sqlite_stage,
        sqlite_selected_tables_json, sqlite_db_storage_key, api_config_json, feed_config_json,
        git_config_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'pending', NULL, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?)`,
    )
    .run(
      id,
      input.datasetId,
      input.kind,
      input.label,
      input.mime,
      input.bytes,
      input.url,
      input.finalUrl,
      input.originalFilename ?? null,
      now,
      now,
    );
  return getSourceById(id)!;
}

type InsertSqliteSourceInput = {
  id?: string;
  datasetId: string;
  label: string;
  originalFilename: string;
  mime: string;
  bytes: number;
  storageKey: string;
  schemaSnapshot: SqliteSchemaSnapshot;
};

export function insertSqliteSource(input: InsertSqliteSourceInput): Source {
  const id = input.id ?? randomUUID();
  const now = new Date().toISOString();
  const schemaJson = JSON.stringify(input.schemaSnapshot);
  getDb()
    .prepare(
      `INSERT INTO sources (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json, sqlite_stage,
        sqlite_selected_tables_json, sqlite_db_storage_key, api_config_json, feed_config_json,
        git_config_json, created_at, updated_at
      ) VALUES (?, ?, 'sqlite', ?, ?, ?, NULL, NULL, ?, 'pending', NULL, ?, ?, 'pending', NULL, ?, NULL, NULL, NULL, ?, ?)`,
    )
    .run(
      id,
      input.datasetId,
      input.label,
      input.mime,
      input.bytes,
      input.storageKey,
      input.originalFilename,
      schemaJson,
      input.storageKey,
      now,
      now,
    );
  return getSourceById(id)!;
}

export function updateSqliteStage(id: string, stage: SqliteStage): Source | undefined {
  const now = new Date().toISOString();
  getDb()
    .prepare(`UPDATE sources SET sqlite_stage = ?, updated_at = ? WHERE id = ?`)
    .run(stage, now, id);
  return getSourceById(id);
}

export function updateSqliteSelectedTables(
  id: string,
  selectedTables: string[],
): Source | undefined {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE sources SET sqlite_selected_tables_json = ?, updated_at = ? WHERE id = ?`,
    )
    .run(JSON.stringify(selectedTables), now, id);
  return getSourceById(id);
}

export function markSourceExtractReady(id: string, storageKey: string): Source | undefined {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE sources SET storage_key = ?, extract_status = 'ready', extract_error = NULL, updated_at = ? WHERE id = ?`,
    )
    .run(storageKey, now, id);
  return getSourceById(id);
}

export function markSourceExtractFailed(
  id: string,
  message: string,
  storageKey?: string | null,
): Source | undefined {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE sources SET storage_key = ?, extract_status = 'failed', extract_error = ?, updated_at = ? WHERE id = ?`,
    )
    .run(storageKey ?? null, message, now, id);
  return getSourceById(id);
}

export function updateSourceLabel(id: string, label: string): Source | undefined {
  const now = new Date().toISOString();
  getDb()
    .prepare(`UPDATE sources SET label = ?, updated_at = ? WHERE id = ?`)
    .run(label, now, id);
  return getSourceById(id);
}

export function deleteSourceById(id: string): boolean {
  const result = getDb().prepare(`DELETE FROM sources WHERE id = ?`).run(id);
  return result.changes > 0;
}