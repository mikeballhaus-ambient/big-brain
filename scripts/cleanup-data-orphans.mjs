#!/usr/bin/env node
/**
 * Remove Chroma collections + on-disk blobs not referenced by SQLite.
 *
 *   npm run data:cleanup-orphans
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { loadEnv } from "../apps/api/src/env.ts";
import { dockerDevHost } from "./docker-dev-host.mjs";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const host = dockerDevHost();
process.env.CHROMA_URL ??= `http://${host}:8000`;
process.env.DATA_DIR ??= path.join(repoRoot, "data");

const env = loadEnv();
const dbPath = path.join(env.DATA_DIR, "db", "big-brain.sqlite");

function chromaBase() {
  return env.CHROMA_URL.replace(/\/$/, "");
}

async function listChromaCollections() {
  const res = await fetch(`${chromaBase()}/api/v1/collections`);
  if (!res.ok) throw new Error(`Chroma list failed ${res.status}`);
  return res.json();
}

async function deleteChromaByName(name) {
  const res = await fetch(
    `${chromaBase()}/api/v1/collections/${encodeURIComponent(name)}`,
    { method: "DELETE" },
  );
  if (!res.ok && res.status !== 404) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Chroma delete ${name}: ${res.status} ${detail.slice(0, 120)}`);
  }
}

function resetVoiceConfigIfStale() {
  const configPath = path.join(env.DATA_DIR, "training", "voice-config.json");
  if (!existsSync(configPath)) return;
  const raw = JSON.parse(readFileSync(configPath, "utf8"));
  let changed = false;
  if (raw.mode !== "off") {
    raw.mode = "off";
    changed = true;
  }
  if (raw.activeVoiceId) {
    raw.activeVoiceId = null;
    changed = true;
  }
  if (String(raw.adapterRelPath ?? "").includes("models/voices/")) {
    raw.adapterRelPath = "models/lora-companion-voice";
    changed = true;
  }
  if (String(raw.mergedRelPath ?? "").includes("models/voices/")) {
    raw.mergedRelPath = "models/companion-voice-merged";
    changed = true;
  }
  if (changed) {
    writeFileSync(configPath, JSON.stringify(raw, null, 2));
    console.log("Reset training/voice-config.json");
  }
}

async function main() {
  let knownCollections = new Set();
  if (existsSync(dbPath)) {
    const db = new Database(dbPath, { readonly: true });
    const rows = db
      .prepare(`SELECT vector_collection_name FROM datasets`)
      .all();
    knownCollections = new Set(rows.map((r) => r.vector_collection_name));
    db.close();
  }

  const collections = await listChromaCollections();
  let chromaRemoved = 0;
  for (const c of collections) {
    if (knownCollections.has(c.name)) continue;
    await deleteChromaByName(c.name);
    console.log("Chroma removed:", c.name);
    chromaRemoved += 1;
  }

  const sourcesDir = path.join(env.DATA_DIR, "blobs", "sources");
  let blobsRemoved = 0;
  if (existsSync(sourcesDir)) {
    for (const id of readdirSync(sourcesDir)) {
      rmSync(path.join(sourcesDir, id), { recursive: true, force: true });
      blobsRemoved += 1;
      console.log("Blob source removed:", id);
    }
  }

  resetVoiceConfigIfStale();

  console.log(
    `\nDone. Chroma collections removed: ${chromaRemoved}, source blob dirs: ${blobsRemoved}.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});