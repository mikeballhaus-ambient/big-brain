import {
  VoiceTrainingConfigSchema,
  type VoiceTrainingConfig,
  type VoiceTrainingConfigPatch,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import {
  readVoiceTrainingConfigFromDb,
  seedVoiceTrainingConfigFromJson,
  writeVoiceTrainingConfigToDb,
} from "./voice-config-db.js";

export function ensureVoiceTrainingConfigReady(env: Env): void {
  seedVoiceTrainingConfigFromJson(env.DATA_DIR);
}

export function getVoiceTrainingConfig(env: Env): VoiceTrainingConfig {
  ensureVoiceTrainingConfigReady(env);
  const stored = readVoiceTrainingConfigFromDb(env.DATA_DIR);
  if (!stored) {
    return VoiceTrainingConfigSchema.parse({});
  }
  return stored;
}

export function patchVoiceTrainingConfig(
  env: Env,
  patch: VoiceTrainingConfigPatch,
): VoiceTrainingConfig {
  ensureVoiceTrainingConfigReady(env);
  const current = getVoiceTrainingConfig(env);
  const next = VoiceTrainingConfigSchema.parse({ ...current, ...patch });
  return writeVoiceTrainingConfigToDb(next);
}