import { EcanLabSettingsSchema, type EcanLabSettings } from "@big-brain/shared";
import type { Env } from "../env.js";
import {
  clearEcanLabPolicyDb,
  readEcanLabPolicyFromDb,
  seedEcanLabPolicyFromJson,
  writeEcanLabPolicyToDb,
} from "./ecan-policy-db.js";

/** Ensure SQLite has policy row; import legacy `data/ecan-lab.json` once if present. */
export function ensureEcanLabPolicyReady(env: Env): void {
  seedEcanLabPolicyFromJson(env.DATA_DIR);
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