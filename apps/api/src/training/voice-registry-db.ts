import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { VoiceRegistrySchema, type VoiceRegistry } from "@big-brain/shared";
import { getDb } from "../db/init.js";

let schemaReady = false;

function legacyRegistryPath(dataDir: string): string {
  return path.join(dataDir, "training", "voices-registry.json");
}

export function ensureVoiceRegistrySchema(): void {
  if (schemaReady) return;
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS voice_registry (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      registry_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  schemaReady = true;
}

/** One-time import from \`data/training/voices-registry.json\` when the row is missing. */
export function seedVoiceRegistryFromJson(dataDir: string): boolean {
  ensureVoiceRegistrySchema();
  const db = getDb();
  const row = db
    .prepare(`SELECT id FROM voice_registry WHERE id = 1`)
    .get() as { id: number } | undefined;
  if (row) return false;

  const jsonPath = legacyRegistryPath(dataDir);
  if (!existsSync(jsonPath)) return false;

  try {
    const registry = VoiceRegistrySchema.parse(
      JSON.parse(readFileSync(jsonPath, "utf8")),
    );
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO voice_registry (id, registry_json, updated_at) VALUES (1, ?, ?)`,
    ).run(JSON.stringify(registry), now);
    console.log(
      "[big-brain] Seeded voice_registry from training/voices-registry.json (SQLite is now source of truth)",
    );
    return true;
  } catch (err) {
    console.warn(
      "[big-brain] voices-registry.json seed skipped:",
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

export function readVoiceRegistryFromDb(dataDir: string): VoiceRegistry | null {
  ensureVoiceRegistrySchema();
  seedVoiceRegistryFromJson(dataDir);
  const row = getDb()
    .prepare(`SELECT registry_json FROM voice_registry WHERE id = 1`)
    .get() as { registry_json: string } | undefined;
  if (!row) return null;
  return VoiceRegistrySchema.parse(JSON.parse(row.registry_json));
}

export function writeVoiceRegistryToDb(registry: VoiceRegistry): VoiceRegistry {
  ensureVoiceRegistrySchema();
  const parsed = VoiceRegistrySchema.parse(registry);
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO voice_registry (id, registry_json, updated_at)
       VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET registry_json = excluded.registry_json, updated_at = excluded.updated_at`,
    )
    .run(JSON.stringify(parsed), now);
  return parsed;
}