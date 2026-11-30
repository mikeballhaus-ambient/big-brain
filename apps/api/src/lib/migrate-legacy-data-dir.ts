import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { repoRoot } from "./repo-root.js";

/**
 * Obsolete dev layout: API cwd was `apps/api/` so `DATA_DIR=./data` landed here.
 * Canonical layout is repo-root `data/` (`scripts/run-dev-api.mjs` + `loadEnv()`).
 */
export function legacyDevDataDir(): string {
  return path.join(repoRoot(), "apps", "api", "data");
}

type VoiceRegistryFile = {
  activeVoiceId: string | null;
  voices: { id: string; [key: string]: unknown }[];
};

function readJsonFile<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, value: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf8");
}

/** Merge registry rows from legacy dev data when canonical file is empty or missing voices. */
function mergeLegacyVoiceRegistry(legacyRoot: string, canonicalDataDir: string): void {
  const legacyPath = path.join(legacyRoot, "training", "voices-registry.json");
  if (!fs.existsSync(legacyPath)) return;

  const legacy = readJsonFile<VoiceRegistryFile>(legacyPath, {
    activeVoiceId: null,
    voices: [],
  });
  const canonPath = path.join(canonicalDataDir, "training", "voices-registry.json");
  const canon = readJsonFile<VoiceRegistryFile>(canonPath, {
    activeVoiceId: null,
    voices: [],
  });

  const byId = new Map<string, VoiceRegistryFile["voices"][0]>();
  for (const v of canon.voices ?? []) byId.set(v.id, v);
  for (const v of legacy.voices ?? []) {
    const existing = byId.get(v.id);
    byId.set(v.id, existing ? { ...existing, ...v } : v);
  }

  const merged: VoiceRegistryFile = {
    activeVoiceId: canon.activeVoiceId ?? legacy.activeVoiceId ?? null,
    voices: [...byId.values()],
  };

  const canonCount = canon.voices?.length ?? 0;
  const shouldWrite =
    merged.voices.length > canonCount ||
    (canonCount === 0 && (legacy.voices?.length ?? 0) > 0);

  if (!shouldWrite) return;
  writeJsonFile(canonPath, merged);
}

function mergeCompanionJson(legacyRoot: string, canonicalDataDir: string): void {
  const legacyPath = path.join(legacyRoot, "companion.json");
  if (!fs.existsSync(legacyPath)) return;

  const legacy = readJsonFile<Record<string, unknown>>(legacyPath, {});
  const canonPath = path.join(canonicalDataDir, "companion.json");
  const canon = readJsonFile<Record<string, unknown>>(canonPath, {});

  const legIds = Array.isArray(legacy.datasetIds) ? (legacy.datasetIds as string[]) : [];
  const canonIds = Array.isArray(canon.datasetIds) ? (canon.datasetIds as string[]) : [];
  const datasetIds = [...new Set([...canonIds, ...legIds])];

  const legacyPrompt =
    typeof legacy.systemPrompt === "string" ? legacy.systemPrompt.trim() : "";
  const canonPrompt =
    typeof canon.systemPrompt === "string" ? canon.systemPrompt.trim() : "";

  let systemPrompt = canonPrompt || legacyPrompt;
  if (legacyPrompt && legacyPrompt !== canonPrompt) {
    const canonIsGeneric =
      !canonPrompt ||
      canonPrompt.includes("one ongoing assistant") ||
      canonPrompt.length < legacyPrompt.length;
    if (canonIsGeneric) systemPrompt = legacyPrompt;
  }

  const merged = {
    ...legacy,
    ...canon,
    datasetIds,
    systemPrompt,
  };
  writeJsonFile(canonPath, merged);
}

function mergeRuntimeConfigJson(legacyRoot: string, canonicalDataDir: string): void {
  const legacyPath = path.join(legacyRoot, "runtime-config.json");
  if (!fs.existsSync(legacyPath)) return;

  const canonPath = path.join(canonicalDataDir, "runtime-config.json");
  if (!fs.existsSync(canonPath)) {
    fs.mkdirSync(path.dirname(canonPath), { recursive: true });
    fs.copyFileSync(legacyPath, canonPath);
    return;
  }

  const legacy = readJsonFile<Record<string, unknown>>(legacyPath, {});
  const canon = readJsonFile<Record<string, unknown>>(canonPath, {});
  writeJsonFile(canonPath, { ...legacy, ...canon });
}

function copyMissingFiles(fromDir: string, toDir: string): void {
  if (!fs.existsSync(fromDir)) return;
  fs.mkdirSync(toDir, { recursive: true });
  for (const name of fs.readdirSync(fromDir)) {
    const src = path.join(fromDir, name);
    const dest = path.join(toDir, name);
    const st = fs.statSync(src);
    if (st.isDirectory()) {
      copyMissingFiles(src, dest);
    } else if (!fs.existsSync(dest)) {
      fs.copyFileSync(src, dest);
    }
  }
}

function mergeLegacySqlite(database: Database.Database, legacyDb: string): void {
  const attachPath = legacyDb.replace(/'/g, "''");
  database.exec(`ATTACH DATABASE '${attachPath}' AS leg`);
  try {
    database.transaction(() => {
      database.exec(`INSERT OR IGNORE INTO datasets SELECT * FROM leg.datasets`);
      database.exec(`INSERT OR IGNORE INTO sources SELECT * FROM leg.sources`);
      database.exec(`
        INSERT OR IGNORE INTO ingest_jobs (
          id, source_id, dataset_id, state, stats_chunks, created_at, updated_at, error_message
        )
        SELECT
          id, source_id, dataset_id, state, stats_chunks, created_at, updated_at, error_message
        FROM leg.ingest_jobs
      `);
    })();
  } finally {
    database.exec("DETACH DATABASE leg");
  }
}

function syncAllDatasetChunkCounts(database: Database.Database): void {
  const now = new Date().toISOString();
  database
    .prepare(
      `UPDATE datasets SET chunk_count = (
         SELECT COALESCE(SUM(stats_chunks), 0)
         FROM ingest_jobs
         WHERE dataset_id = datasets.id AND state = 'done'
       ), updated_at = ?`,
    )
    .run(now);
}

/**
 * Merge obsolete `apps/api/data` into canonical `DATA_DIR`, then delete the legacy tree.
 * Returns true when legacy data was present and consolidated.
 */
export function migrateLegacyDevData(
  database: Database.Database,
  canonicalDataDir: string,
): boolean {
  const legacyRoot = legacyDevDataDir();
  if (path.resolve(legacyRoot) === path.resolve(canonicalDataDir)) return false;
  if (!fs.existsSync(legacyRoot)) return false;

  const legacyDb = path.join(legacyRoot, "db", "big-brain.sqlite");
  const canonDb = path.join(canonicalDataDir, "db", "big-brain.sqlite");
  if (fs.existsSync(legacyDb) && path.resolve(legacyDb) !== path.resolve(canonDb)) {
    mergeLegacySqlite(database, legacyDb);
    syncAllDatasetChunkCounts(database);
  }

  mergeLegacyVoiceRegistry(legacyRoot, canonicalDataDir);
  mergeCompanionJson(legacyRoot, canonicalDataDir);
  mergeRuntimeConfigJson(legacyRoot, canonicalDataDir);

  copyMissingFiles(path.join(legacyRoot, "blobs"), path.join(canonicalDataDir, "blobs"));
  copyMissingFiles(path.join(legacyRoot, "training"), path.join(canonicalDataDir, "training"));
  copyMissingFiles(path.join(legacyRoot, "models"), path.join(canonicalDataDir, "models"));

  fs.rmSync(legacyRoot, { recursive: true, force: true });
  return true;
}