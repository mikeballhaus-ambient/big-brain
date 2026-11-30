import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  VoiceTrainingConfigSchema,
  type VoiceTrainingConfig,
  type VoiceTrainingConfigPatch,
} from "@big-brain/shared";
import type { Env } from "../env.js";

function configPath(dataDir: string): string {
  return path.join(dataDir, "training", "voice-config.json");
}

export function getVoiceTrainingConfig(env: Env): VoiceTrainingConfig {
  const p = configPath(env.DATA_DIR);
  if (!existsSync(p)) {
    return VoiceTrainingConfigSchema.parse({});
  }
  return VoiceTrainingConfigSchema.parse(JSON.parse(readFileSync(p, "utf8")));
}

export function patchVoiceTrainingConfig(
  env: Env,
  patch: VoiceTrainingConfigPatch,
): VoiceTrainingConfig {
  const current = getVoiceTrainingConfig(env);
  const next = VoiceTrainingConfigSchema.parse({ ...current, ...patch });
  const p = configPath(env.DATA_DIR);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(next, null, 2), "utf8");
  return next;
}