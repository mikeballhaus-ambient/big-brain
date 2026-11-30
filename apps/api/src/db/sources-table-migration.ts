import type Database from "better-sqlite3";

type IngestJobBackupRow = {
  id: string;
  source_id: string;
  dataset_id: string;
  state: string;
  stats_chunks: number | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};

/** SQLite clears child `ingest_jobs` rows when `sources` is dropped (FK). */
export function backupIngestJobsBeforeSourcesRecreate(
  database: Database.Database,
): IngestJobBackupRow[] {
  const table = database
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'ingest_jobs'`,
    )
    .get() as { name: string } | undefined;
  if (!table) return [];
  return database
    .prepare(
      `SELECT id, source_id, dataset_id, state, stats_chunks, error_message, created_at, updated_at
       FROM ingest_jobs`,
    )
    .all() as IngestJobBackupRow[];
}

export function restoreIngestJobsAfterSourcesRecreate(
  database: Database.Database,
  backup: IngestJobBackupRow[],
): number {
  if (backup.length === 0) return 0;
  const insert = database.prepare(
    `INSERT OR IGNORE INTO ingest_jobs (
      id, source_id, dataset_id, state, stats_chunks, error_message, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  let restored = 0;
  for (const row of backup) {
    const sourceExists = database
      .prepare(`SELECT 1 FROM sources WHERE id = ?`)
      .get(row.source_id);
    if (!sourceExists) continue;
    const result = insert.run(
      row.id,
      row.source_id,
      row.dataset_id,
      row.state,
      row.stats_chunks,
      row.error_message,
      row.created_at,
      row.updated_at,
    );
    if (result.changes > 0) restored += 1;
  }
  return restored;
}