import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { EcanLabSettingsSchema, type EcanLabSettings } from "@big-brain/shared";
import { getDb } from "../db/init.js";
import { repoRoot } from "../lib/repo-root.js";

let schemaReady = false;

export function ensureEcanLabPolicySchema(): void {
  if (schemaReady) return;
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS ecan_lab_policy (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      settings_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  schemaReady = true;
}

/** One-time import from \`data/ecan-lab.json\` when SQLite row is missing. */
export function seedEcanLabPolicyFromJson(dataDir: string): boolean {
  ensureEcanLabPolicySchema();
  const db = getDb();
  const row = db
    .prepare(`SELECT id FROM ecan_lab_policy WHERE id = 1`)
    .get() as { id: number } | undefined;
  if (row) return false;

  const candidates = [
    path.join(dataDir, "ecan-lab.json"),
    path.join(repoRoot(), "config", "ecan-lab.strict-testing.json"),
  ];
  const jsonPath = candidates.find((p) => existsSync(p));
  if (!jsonPath) return false;

  try {
    const raw = JSON.parse(readFileSync(jsonPath, "utf8"));
    const settings = EcanLabSettingsSchema.parse(raw);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO ecan_lab_policy (id, settings_json, updated_at) VALUES (1, ?, ?)`,
    ).run(JSON.stringify(settings), now);
    console.log(
      `[big-brain] Seeded ecan_lab_policy from ${path.relative(repoRoot(), jsonPath) || jsonPath} (SQLite is source of truth)`,
    );
    return true;
  } catch (err) {
    console.warn(
      "[big-brain] ecan-lab.json seed skipped:",
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

export function readEcanLabPolicyFromDb(): EcanLabSettings {
  ensureEcanLabPolicySchema();
  const db = getDb();
  const row = db
    .prepare(`SELECT settings_json FROM ecan_lab_policy WHERE id = 1`)
    .get() as { settings_json: string } | undefined;
  if (!row) return {};
  try {
    return EcanLabSettingsSchema.parse(JSON.parse(row.settings_json));
  } catch {
    return {};
  }
}

export function writeEcanLabPolicyToDb(
  settings: EcanLabSettings,
): EcanLabSettings {
  ensureEcanLabPolicySchema();
  const parsed = EcanLabSettingsSchema.parse(settings);
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare(
    `INSERT INTO ecan_lab_policy (id, settings_json, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at`,
  ).run(JSON.stringify(parsed), now);
  return parsed;
}

export function clearEcanLabPolicyDb(): void {
  ensureEcanLabPolicySchema();
  getDb().prepare(`DELETE FROM ecan_lab_policy WHERE id = 1`).run();
}