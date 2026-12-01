import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  EcanCompetenceCatalogSchema,
  type EcanCompetenceCatalog,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { getDb } from "../db/init.js";

let schemaReady = false;

export function bundledCompetenceCatalogPath(): string {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  return path.join(dir, "data", "competence-catalog.json");
}

export function ensureCompetenceCatalogSchema(): void {
  if (schemaReady) return;
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS ecan_competence_catalog (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      catalog_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  schemaReady = true;
}

function loadCatalogFromFile(filePath: string): EcanCompetenceCatalog | null {
  if (!existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(readFileSync(filePath, "utf8"));
    return EcanCompetenceCatalogSchema.parse(raw);
  } catch {
    return null;
  }
}

/** One-time seed: \`data/competence-catalog.json\` if present, else bundled repo JSON. */
export function seedCompetenceCatalogFromJson(env: Env): boolean {
  ensureCompetenceCatalogSchema();
  const db = getDb();
  const row = db
    .prepare(`SELECT id FROM ecan_competence_catalog WHERE id = 1`)
    .get() as { id: number } | undefined;
  if (row) return false;

  const dataPath = path.join(env.DATA_DIR, "competence-catalog.json");
  const catalog =
    loadCatalogFromFile(dataPath) ??
    loadCatalogFromFile(bundledCompetenceCatalogPath());
  if (!catalog) {
    console.warn("[big-brain] No competence catalog seed file found");
    return false;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO ecan_competence_catalog (id, catalog_json, updated_at) VALUES (1, ?, ?)`,
  ).run(JSON.stringify(catalog), now);
  const source = existsSync(dataPath) ? "data/competence-catalog.json" : "bundled";
  console.log(
    `[big-brain] Seeded ecan_competence_catalog from ${source} (SQLite is now source of truth)`,
  );
  return true;
}

export function readCompetenceCatalogFromDb(): EcanCompetenceCatalog {
  ensureCompetenceCatalogSchema();
  const db = getDb();
  const row = db
    .prepare(`SELECT catalog_json FROM ecan_competence_catalog WHERE id = 1`)
    .get() as { catalog_json: string } | undefined;
  if (!row) {
    throw new Error(
      "ecan_competence_catalog is empty — call ensureCompetenceCatalogReady() after initDb",
    );
  }
  return EcanCompetenceCatalogSchema.parse(JSON.parse(row.catalog_json));
}

export function writeCompetenceCatalogToDb(
  catalog: EcanCompetenceCatalog,
): EcanCompetenceCatalog {
  ensureCompetenceCatalogSchema();
  const parsed = EcanCompetenceCatalogSchema.parse(catalog);
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO ecan_competence_catalog (id, catalog_json, updated_at)
       VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET catalog_json = excluded.catalog_json, updated_at = excluded.updated_at`,
    )
    .run(JSON.stringify(parsed), now);
  return parsed;
}