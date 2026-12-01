import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  VoiceTrainingConfigSchema,
  type VoiceTrainingConfig,
} from "@big-brain/shared";
import { getDb } from "../db/init.js";

let schemaReady = false;

function legacyConfigPath(dataDir: string): string {
  return path.join(dataDir, "training", "voice-config.json");
}

export function ensureVoiceTrainingConfigSchema(): void {
  if (schemaReady) return;
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS voice_training_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      config_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  schemaReady = true;
}

/** One-time import from \`data/training/voice-config.json\` when the row is missing. */
export function seedVoiceTrainingConfigFromJson(dataDir: string): boolean {
  ensureVoiceTrainingConfigSchema();
  const db = getDb();
  const row = db
    .prepare(`SELECT id FROM voice_training_config WHERE id = 1`)
    .get() as { id: number } | undefined;
  if (row) return false;

  const jsonPath = legacyConfigPath(dataDir);
  if (!existsSync(jsonPath)) return false;

  try {
    const config = VoiceTrainingConfigSchema.parse(
      JSON.parse(readFileSync(jsonPath, "utf8")),
    );
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO voice_training_config (id, config_json, updated_at) VALUES (1, ?, ?)`,
    ).run(JSON.stringify(config), now);
    console.log(
      "[big-brain] Seeded voice_training_config from training/voice-config.json (SQLite is now source of truth)",
    );
    return true;
  } catch (err) {
    console.warn(
      "[big-brain] voice-config.json seed skipped:",
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

export function readVoiceTrainingConfigFromDb(
  dataDir: string,
): VoiceTrainingConfig | null {
  ensureVoiceTrainingConfigSchema();
  seedVoiceTrainingConfigFromJson(dataDir);
  const row = getDb()
    .prepare(`SELECT config_json FROM voice_training_config WHERE id = 1`)
    .get() as { config_json: string } | undefined;
  if (!row) return null;
  return VoiceTrainingConfigSchema.parse(JSON.parse(row.config_json));
}

export function writeVoiceTrainingConfigToDb(
  config: VoiceTrainingConfig,
): VoiceTrainingConfig {
  ensureVoiceTrainingConfigSchema();
  const parsed = VoiceTrainingConfigSchema.parse(config);
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO voice_training_config (id, config_json, updated_at)
       VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`,
    )
    .run(JSON.stringify(parsed), now);
  return parsed;
}