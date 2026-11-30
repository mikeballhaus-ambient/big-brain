import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { voiceDataPaths } from "@big-brain/shared";
import type { Env } from "../env.js";
import { voiceExportsDir } from "./voice-registry-store.js";

const SKIP_EXPORT_FILES = new Set(["bundle.jsonl", "voice-sft-merged.jsonl"]);

function countNonEmptyLines(text: string): number {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean).length;
}

function readExportLines(exportsDir: string): string[] {
  if (!existsSync(exportsDir)) return [];
  const names = readdirSync(exportsDir)
    .filter((n) => n.endsWith(".jsonl") && !SKIP_EXPORT_FILES.has(n))
    .sort();
  const lines: string[] = [];
  for (const name of names) {
    const raw = readFileSync(path.join(exportsDir, name), "utf8");
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (t) lines.push(t);
    }
  }
  return lines;
}

export function getVoiceExamplesContent(
  env: Env,
  voiceId: string,
): { jsonl: string; lineCount: number; bundleJsonl: string; bundleLineCount: number } {
  const exportsDir = voiceExportsDir(env, voiceId);
  const lines = readExportLines(exportsDir);
  const jsonl = lines.length > 0 ? `${lines.join("\n")}\n` : "";

  const bundleAbs = path.join(env.DATA_DIR, voiceDataPaths(voiceId).bundleRelPath);
  let bundleJsonl = "";
  if (existsSync(bundleAbs)) {
    bundleJsonl = readFileSync(bundleAbs, "utf8");
  }
  return {
    jsonl,
    lineCount: lines.length,
    bundleJsonl,
    bundleLineCount: countNonEmptyLines(bundleJsonl),
  };
}

/** Replace all per-voice export JSONL files with one edited file. */
export function replaceVoiceExamplesJsonl(
  env: Env,
  voiceId: string,
  jsonl: string,
): number {
  const exportsDir = voiceExportsDir(env, voiceId);
  mkdirSync(exportsDir, { recursive: true });
  if (existsSync(exportsDir)) {
    for (const name of readdirSync(exportsDir)) {
      if (!name.endsWith(".jsonl") || SKIP_EXPORT_FILES.has(name)) continue;
      rmSync(path.join(exportsDir, name), { force: true });
    }
  }
  const lines = jsonl
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    JSON.parse(line);
  }
  if (lines.length > 0) {
    writeFileSync(
      path.join(exportsDir, "edited.jsonl"),
      `${lines.join("\n")}\n`,
      "utf8",
    );
  }
  return lines.length;
}