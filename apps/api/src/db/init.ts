import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { migrateLegacyDevData } from "../lib/migrate-legacy-data-dir.js";
import {
  backupIngestJobsBeforeSourcesRecreate,
  restoreIngestJobsAfterSourcesRecreate,
} from "./sources-table-migration.js";

let db: Database.Database | null = null;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS datasets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  vector_collection_name TEXT NOT NULL UNIQUE,
  parse_profile_id TEXT,
  parse_profile_version INTEGER NOT NULL DEFAULT 1,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'empty' CHECK (status IN ('empty', 'indexing', 'ready', 'error')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_datasets_updated_at ON datasets (updated_at DESC);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  dataset_id TEXT NOT NULL REFERENCES datasets (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('file', 'url', 'sqlite', 'api')),
  original_filename TEXT,
  sqlite_schema_json TEXT,
  label TEXT NOT NULL,
  mime TEXT,
  bytes INTEGER,
  url TEXT,
  final_url TEXT,
  storage_key TEXT,
  extract_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (extract_status IN ('pending', 'ready', 'failed')),
  extract_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sources_dataset_id ON sources (dataset_id);

CREATE TABLE IF NOT EXISTS ingest_jobs (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  dataset_id TEXT NOT NULL REFERENCES datasets (id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'done' CHECK (state IN ('queued', 'running', 'done', 'failed')),
  stats_chunks INTEGER,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ingest_jobs_dataset_id ON ingest_jobs (dataset_id);
`;

export function initDb(dataDir: string): void {
  const dir = path.join(dataDir, "db");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "big-brain.sqlite");
  db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA_SQL);
  migrateSchema(db);
  if (migrateLegacyDevData(db, dataDir)) {
    console.warn(
      "[big-brain] Consolidated obsolete apps/api/data into repo-root data/ and removed the legacy folder.",
    );
  }
}

function migrateSchema(database: Database.Database): void {
  const ingestCols = database
    .prepare("PRAGMA table_info(ingest_jobs)")
    .all() as { name: string }[];
  if (!ingestCols.some((c) => c.name === "error_message")) {
    database.exec("ALTER TABLE ingest_jobs ADD COLUMN error_message TEXT");
  }

  const datasetCols = database
    .prepare("PRAGMA table_info(datasets)")
    .all() as { name: string }[];
  if (!datasetCols.some((c) => c.name === "sqlite_join_profile_json")) {
    database.exec("ALTER TABLE datasets ADD COLUMN sqlite_join_profile_json TEXT");
  }

  const sourceDef = database
    .prepare(
      `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sources'`,
    )
    .get() as { sql: string } | undefined;
  const sourceSql = sourceDef?.sql ?? "";
  const needsSqliteKind =
    sourceSql.length > 0 && !sourceSql.includes("'sqlite'");
  const sourceCols = database
    .prepare("PRAGMA table_info(sources)")
    .all() as { name: string }[];
  const needsSqliteCols =
    !sourceCols.some((c) => c.name === "original_filename") ||
    !sourceCols.some((c) => c.name === "sqlite_schema_json");

  const sourceColsAfter = database
    .prepare("PRAGMA table_info(sources)")
    .all() as { name: string }[];
  if (!sourceColsAfter.some((c) => c.name === "sqlite_stage")) {
    database.exec(
      `ALTER TABLE sources ADD COLUMN sqlite_stage TEXT DEFAULT 'pending'`,
    );
  }
  if (!sourceColsAfter.some((c) => c.name === "sqlite_selected_tables_json")) {
    database.exec(`ALTER TABLE sources ADD COLUMN sqlite_selected_tables_json TEXT`);
  }
  const cols2 = database
    .prepare("PRAGMA table_info(sources)")
    .all() as { name: string }[];
  if (!cols2.some((c) => c.name === "sqlite_db_storage_key")) {
    database.exec(`ALTER TABLE sources ADD COLUMN sqlite_db_storage_key TEXT`);
    database.exec(
      `UPDATE sources SET sqlite_db_storage_key = storage_key
       WHERE kind = 'sqlite' AND storage_key IS NOT NULL
         AND storage_key LIKE '%database%'`,
    );
  }

  const cols3 = database
    .prepare("PRAGMA table_info(sources)")
    .all() as { name: string }[];
  if (!cols3.some((c) => c.name === "api_config_json")) {
    database.exec(`ALTER TABLE sources ADD COLUMN api_config_json TEXT`);
  }

  const sourceDefAfter = database
    .prepare(
      `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sources'`,
    )
    .get() as { sql: string } | undefined;
  const sourceSqlAfter = sourceDefAfter?.sql ?? "";
  const needsApiKind =
    sourceSqlAfter.length > 0 && !sourceSqlAfter.includes("'api'");

  if (needsApiKind) {
    database.exec(`
      CREATE TABLE sources_api_migration (
        id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL REFERENCES datasets (id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'url', 'sqlite', 'api')),
        label TEXT NOT NULL,
        mime TEXT,
        bytes INTEGER,
        url TEXT,
        final_url TEXT,
        storage_key TEXT,
        extract_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (extract_status IN ('pending', 'ready', 'failed')),
        extract_error TEXT,
        original_filename TEXT,
        sqlite_schema_json TEXT,
        sqlite_stage TEXT DEFAULT 'pending',
        sqlite_selected_tables_json TEXT,
        sqlite_db_storage_key TEXT,
        api_config_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO sources_api_migration (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json,
        sqlite_stage, sqlite_selected_tables_json, sqlite_db_storage_key,
        api_config_json, created_at, updated_at
      )
      SELECT
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json,
        COALESCE(sqlite_stage, 'pending'), sqlite_selected_tables_json,
        sqlite_db_storage_key, api_config_json, created_at, updated_at
      FROM sources;
      DROP TABLE sources;
      ALTER TABLE sources_api_migration RENAME TO sources;
      CREATE INDEX IF NOT EXISTS idx_sources_dataset_id ON sources (dataset_id);
    `);
  }

  if (needsSqliteKind || needsSqliteCols) {
    database.exec(`
      CREATE TABLE sources_migration (
        id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL REFERENCES datasets (id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'url', 'sqlite')),
        label TEXT NOT NULL,
        mime TEXT,
        bytes INTEGER,
        url TEXT,
        final_url TEXT,
        storage_key TEXT,
        extract_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (extract_status IN ('pending', 'ready', 'failed')),
        extract_error TEXT,
  original_filename TEXT,
  sqlite_schema_json TEXT,
  sqlite_stage TEXT DEFAULT 'pending',
  sqlite_selected_tables_json TEXT,
  sqlite_db_storage_key TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
      INSERT INTO sources_migration (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json,
        sqlite_stage, sqlite_selected_tables_json, created_at, updated_at
      )
      SELECT
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json,
        COALESCE(sqlite_stage, 'pending'), sqlite_selected_tables_json,
        created_at, updated_at
      FROM sources;
      DROP TABLE sources;
      ALTER TABLE sources_migration RENAME TO sources;
      CREATE INDEX IF NOT EXISTS idx_sources_dataset_id ON sources (dataset_id);
    `);
  }

  const colsFeed = database
    .prepare("PRAGMA table_info(sources)")
    .all() as { name: string }[];
  if (!colsFeed.some((c) => c.name === "feed_config_json")) {
    database.exec(`ALTER TABLE sources ADD COLUMN feed_config_json TEXT`);
  }

  const sourceDefFeed = database
    .prepare(
      `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sources'`,
    )
    .get() as { sql: string } | undefined;
  const sourceSqlFeed = sourceDefFeed?.sql ?? "";
  const needsFeedKind =
    sourceSqlFeed.length > 0 && !sourceSqlFeed.includes("'feed'");

  if (needsFeedKind) {
    database.exec(`
      CREATE TABLE sources_feed_migration (
        id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL REFERENCES datasets (id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'url', 'sqlite', 'api', 'feed')),
        label TEXT NOT NULL,
        mime TEXT,
        bytes INTEGER,
        url TEXT,
        final_url TEXT,
        storage_key TEXT,
        extract_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (extract_status IN ('pending', 'ready', 'failed')),
        extract_error TEXT,
        original_filename TEXT,
        sqlite_schema_json TEXT,
        sqlite_stage TEXT DEFAULT 'pending',
        sqlite_selected_tables_json TEXT,
        sqlite_db_storage_key TEXT,
        api_config_json TEXT,
        feed_config_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO sources_feed_migration (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json,
        sqlite_stage, sqlite_selected_tables_json, sqlite_db_storage_key,
        api_config_json, feed_config_json, created_at, updated_at
      )
      SELECT
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json,
        COALESCE(sqlite_stage, 'pending'), sqlite_selected_tables_json,
        sqlite_db_storage_key, api_config_json, feed_config_json, created_at, updated_at
      FROM sources;
      DROP TABLE sources;
      ALTER TABLE sources_feed_migration RENAME TO sources;
      CREATE INDEX IF NOT EXISTS idx_sources_dataset_id ON sources (dataset_id);
    `);
  }

  const colsGit = database
    .prepare("PRAGMA table_info(sources)")
    .all() as { name: string }[];
  if (!colsGit.some((c) => c.name === "git_config_json")) {
    database.exec(`ALTER TABLE sources ADD COLUMN git_config_json TEXT`);
  }

  const sourceDefGit = database
    .prepare(
      `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sources'`,
    )
    .get() as { sql: string } | undefined;
  const sourceSqlGit = sourceDefGit?.sql ?? "";
  const needsGitKind =
    sourceSqlGit.length > 0 && !sourceSqlGit.includes("'git'");

  if (needsGitKind) {
    const ingestJobsBackup = backupIngestJobsBeforeSourcesRecreate(database);
    database.exec(`
      CREATE TABLE sources_git_migration (
        id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL REFERENCES datasets (id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('file', 'url', 'sqlite', 'api', 'feed', 'git')),
        label TEXT NOT NULL,
        mime TEXT,
        bytes INTEGER,
        url TEXT,
        final_url TEXT,
        storage_key TEXT,
        extract_status TEXT NOT NULL DEFAULT 'pending'
          CHECK (extract_status IN ('pending', 'ready', 'failed')),
        extract_error TEXT,
        original_filename TEXT,
        sqlite_schema_json TEXT,
        sqlite_stage TEXT DEFAULT 'pending',
        sqlite_selected_tables_json TEXT,
        sqlite_db_storage_key TEXT,
        api_config_json TEXT,
        feed_config_json TEXT,
        git_config_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO sources_git_migration (
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json,
        sqlite_stage, sqlite_selected_tables_json, sqlite_db_storage_key,
        api_config_json, feed_config_json, git_config_json, created_at, updated_at
      )
      SELECT
        id, dataset_id, kind, label, mime, bytes, url, final_url, storage_key,
        extract_status, extract_error, original_filename, sqlite_schema_json,
        COALESCE(sqlite_stage, 'pending'), sqlite_selected_tables_json,
        sqlite_db_storage_key, api_config_json, feed_config_json, git_config_json,
        created_at, updated_at
      FROM sources;
      DROP TABLE sources;
      ALTER TABLE sources_git_migration RENAME TO sources;
      CREATE INDEX IF NOT EXISTS idx_sources_dataset_id ON sources (dataset_id);
    `);
    restoreIngestJobsAfterSourcesRecreate(database, ingestJobsBackup);
  }
}

export function getDb(): Database.Database {
  if (!db) {
    throw new Error("Database not initialized — call initDb() first");
  }
  return db;
}