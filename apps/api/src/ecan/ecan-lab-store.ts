import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  EcanLabSettingsSchema,
  McpToolArgPolicySchema,
  type EcanLabSettings,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { repoRoot } from "../lib/repo-root.js";
import {
  clearEcanLabPolicyDb,
  readEcanLabPolicyFromDb,
  seedEcanLabPolicyFromJson,
  writeEcanLabPolicyToDb,
} from "./ecan-policy-db.js";

function mergeDefaultMcpToolArgPolicyIfMissing(): void {
  const current = readEcanLabPolicyFromDb();
  if (current.mcpToolArgPolicy) return;

  const candidates = [
    path.join(repoRoot(), "config", "mcp-tool-arg-policy.strict-testing.json"),
    path.join(repoRoot(), "data", "mcp-tool-arg-policy.json"),
  ];
  const jsonPath = candidates.find((p) => existsSync(p));
  if (!jsonPath) return;

  try {
    const raw = JSON.parse(readFileSync(jsonPath, "utf8"));
    const policy = McpToolArgPolicySchema.parse(raw);
    writeEcanLabPolicyToDb({ ...current, mcpToolArgPolicy: policy });
    console.log(
      `[big-brain] Merged mcpToolArgPolicy from ${path.relative(repoRoot(), jsonPath) || jsonPath}`,
    );
  } catch (err) {
    console.warn(
      "[big-brain] mcp-tool-arg-policy merge skipped:",
      err instanceof Error ? err.message : err,
    );
  }
}

/** Ensure SQLite has policy row; import legacy `data/ecan-lab.json` once if present. */
export function ensureEcanLabPolicyReady(env: Env): void {
  seedEcanLabPolicyFromJson(env.DATA_DIR);
  mergeDefaultMcpToolArgPolicyIfMissing();
}

export function readEcanLabSettings(env: Env): EcanLabSettings {
  ensureEcanLabPolicyReady(env);
  return readEcanLabPolicyFromDb();
}

export function writeEcanLabSettings(
  env: Env,
  patch: EcanLabSettings,
): EcanLabSettings {
  ensureEcanLabPolicyReady(env);
  const current = readEcanLabPolicyFromDb();
  const merged = EcanLabSettingsSchema.parse({ ...current, ...patch });
  return writeEcanLabPolicyToDb(merged);
}

export function isEcanLabApiEnabled(env: Env): boolean {
  return env.BB_ECAN_LAB !== false;
}

export function clearEcanLabSettings(env: Env): void {
  clearEcanLabPolicyDb();
  void env;
}