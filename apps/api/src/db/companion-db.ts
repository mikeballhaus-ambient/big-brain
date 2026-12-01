import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { AgentProfileSchema, type AgentProfile } from "@big-brain/shared";
import { getDb } from "./init.js";

let schemaReady = false;

export function ensureCompanionProfileSchema(): void {
  if (schemaReady) return;
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS companion_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      profile_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  schemaReady = true;
}

/** One-time import from \`data/companion.json\` when the row is missing. */
export function seedCompanionProfileFromJson(dataDir: string): boolean {
  ensureCompanionProfileSchema();
  const db = getDb();
  const row = db
    .prepare(`SELECT id FROM companion_profile WHERE id = 1`)
    .get() as { id: number } | undefined;
  if (row) return false;

  const jsonPath = path.join(dataDir, "companion.json");
  if (!existsSync(jsonPath)) return false;

  try {
    const raw = JSON.parse(readFileSync(jsonPath, "utf8"));
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO companion_profile (id, profile_json, updated_at) VALUES (1, ?, ?)`,
    ).run(JSON.stringify(raw), now);
    console.log(
      "[big-brain] Seeded companion_profile from data/companion.json (SQLite is now source of truth)",
    );
    return true;
  } catch (err) {
    console.warn(
      "[big-brain] companion.json seed skipped:",
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

export function readCompanionProfileRaw(dataDir: string): unknown | null {
  ensureCompanionProfileSchema();
  seedCompanionProfileFromJson(dataDir);
  const row = getDb()
    .prepare(`SELECT profile_json FROM companion_profile WHERE id = 1`)
    .get() as { profile_json: string } | undefined;
  if (!row) return null;
  return JSON.parse(row.profile_json);
}

export function writeCompanionProfileToDb(profile: AgentProfile): AgentProfile {
  ensureCompanionProfileSchema();
  const parsed = AgentProfileSchema.parse(profile);
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO companion_profile (id, profile_json, updated_at)
       VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at`,
    )
    .run(JSON.stringify(parsed), now);
  return parsed;
}