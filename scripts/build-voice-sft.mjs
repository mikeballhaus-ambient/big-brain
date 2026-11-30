#!/usr/bin/env node
/**
 * Merge voice seed + voice-specific exports into TRL-ready JSONL.
 *
 *   npm run train:build-sft
 *   VOICE_ID=<uuid> npm run train:build-sft
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataRoot = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(root, "data");
const voiceId = process.env.VOICE_ID?.trim() || "";

const seedPath = path.join(dataRoot, "training", "voice-seed.jsonl");
if (!existsSync(seedPath)) {
  const legacySeed = path.join(root, "data/training/voice-seed.jsonl");
  if (existsSync(legacySeed)) {
    // use repo seed when DATA_DIR has no seed yet
  }
}
const effectiveSeed = existsSync(seedPath)
  ? seedPath
  : path.join(root, "data/training/voice-seed.jsonl");

let exportsDir;
let outPath;
if (voiceId) {
  const voiceBase = path.join(dataRoot, "training", "voices", voiceId);
  exportsDir = path.join(voiceBase, "exports");
  outPath = path.join(voiceBase, "bundle.jsonl");
} else {
  exportsDir = path.join(dataRoot, "training", "exports");
  outPath = path.join(exportsDir, "voice-sft-merged.jsonl");
}

function readJsonlLines(filePath) {
  if (!existsSync(filePath)) return [];
  return readFileSync(filePath, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      try {
        const row = JSON.parse(line);
        if (!Array.isArray(row.messages)) {
          throw new Error("missing messages[]");
        }
        return row;
      } catch (e) {
        throw new Error(`${filePath}:${i + 1} — ${e instanceof Error ? e.message : e}`);
      }
    });
}

function normalizeLegacyExport(row) {
  const messages = row.messages.filter(
    (m) => m.role === "user" || m.role === "assistant" || m.role === "system",
  );
  if (messages.length < 2) return null;
  if (messages[0]?.role !== "system") {
    console.warn(
      `Skipping export row without system message (session ${row.sessionId ?? "?"})`,
    );
    return null;
  }
  return { messages };
}

const merged = [];
for (const row of readJsonlLines(effectiveSeed)) merged.push(row);

if (existsSync(exportsDir)) {
  for (const name of readdirSync(exportsDir)) {
    if (!name.endsWith(".jsonl") || name === "bundle.jsonl" || name === "voice-sft-merged.jsonl")
      continue;
    const filePath = path.join(exportsDir, name);
    for (const row of readJsonlLines(filePath)) {
      if (row.sessionId) {
        const n = normalizeLegacyExport(row);
        if (n) merged.push(n);
      } else if (Array.isArray(row.messages)) {
        merged.push({ messages: row.messages });
      }
    }
  }
}

mkdirSync(path.dirname(outPath), { recursive: true });
const body = merged.map((r) => JSON.stringify(r)).join("\n") + "\n";
writeFileSync(outPath, body, "utf8");
console.log(`Wrote ${merged.length} example(s) → ${outPath}`);