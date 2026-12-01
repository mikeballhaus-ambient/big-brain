import {
  DEFAULT_STANDARD_VOICE_ID,
  STANDARD_VOICE_NAME,
  STANDARD_VOICE_DESCRIPTION,
  isStandardVoiceId,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import {
  getVoiceTrainingConfig,
  patchVoiceTrainingConfig,
} from "./voice-config-store.js";
import {
  getVoice,
  listVoices,
  patchVoice,
  setActiveVoice,
  upsertPresetVoice,
} from "./voice-registry-store.js";

export function ensureDefaultStandardVoice(env: Env): {
  voiceCreated: boolean;
  voiceId: string;
} {
  const registry = listVoices(env);
  const hadVoice = registry.voices.some((v) => v.id === DEFAULT_STANDARD_VOICE_ID);
  upsertPresetVoice(
    env,
    DEFAULT_STANDARD_VOICE_ID,
    STANDARD_VOICE_NAME,
    STANDARD_VOICE_DESCRIPTION,
  );
  const standard = getVoice(env, DEFAULT_STANDARD_VOICE_ID);
  if (
    standard &&
    standard.description?.trim() !== STANDARD_VOICE_DESCRIPTION.trim()
  ) {
    patchVoice(env, DEFAULT_STANDARD_VOICE_ID, {
      description: STANDARD_VOICE_DESCRIPTION,
    });
  }
  return { voiceCreated: !hadVoice, voiceId: DEFAULT_STANDARD_VOICE_ID };
}

/** When no personality is active, default to Standard (prompt-only). */
export function ensureStandardVoiceActiveWhenIdle(env: Env): boolean {
  ensureDefaultStandardVoice(env);
  const registry = listVoices(env);
  const config = getVoiceTrainingConfig(env);
  const activeId = registry.activeVoiceId ?? config.activeVoiceId;
  if (activeId) return false;
  if (config.mode === "merged" || config.mode === "adapter") return false;
  setActiveVoice(env, DEFAULT_STANDARD_VOICE_ID);
  patchVoiceTrainingConfig(env, {
    activeVoiceId: DEFAULT_STANDARD_VOICE_ID,
    mode: "off",
  });
  return true;
}

/** Stale adapter/merged mode with Standard (or no voice) active — reset prompt-only inference. */
export function reconcileVoiceModeWhenStandardActive(env: Env): boolean {
  const registry = listVoices(env);
  const config = getVoiceTrainingConfig(env);
  const activeId = registry.activeVoiceId ?? config.activeVoiceId;
  if (activeId && !isStandardVoiceId(activeId)) return false;
  if (config.mode === "off") return false;
  patchVoiceTrainingConfig(env, {
    mode: "off",
    activeVoiceId: activeId ?? DEFAULT_STANDARD_VOICE_ID,
  });
  return true;
}

export { isStandardVoiceId };