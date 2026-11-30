import { SqliteJoinProfileSchema, type SqliteJoinProfile } from "@big-brain/shared";
import { getDb } from "./init.js";

export function getDatasetSqliteJoinProfile(
  datasetId: string,
): SqliteJoinProfile | null {
  const row = getDb()
    .prepare(`SELECT sqlite_join_profile_json FROM datasets WHERE id = ?`)
    .get(datasetId) as { sqlite_join_profile_json: string | null } | undefined;
  if (!row?.sqlite_join_profile_json) return null;
  try {
    const parsed = SqliteJoinProfileSchema.safeParse(
      JSON.parse(row.sqlite_join_profile_json),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function setDatasetSqliteJoinProfile(
  datasetId: string,
  profile: SqliteJoinProfile,
): void {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `UPDATE datasets SET sqlite_join_profile_json = ?, updated_at = ? WHERE id = ?`,
    )
    .run(JSON.stringify(profile), now, datasetId);
}