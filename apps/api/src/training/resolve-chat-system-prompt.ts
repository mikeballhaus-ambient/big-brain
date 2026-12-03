import {
  COMPANION_GLOBAL_BASE_PROMPT,
  DEFAULT_STANDARD_VOICE_ID,
  STANDARD_VOICE_DESCRIPTION,
  buildVoiceSystemPrompt,
  isStandardVoiceId,
  resolveActiveVoiceIdForChat,
  stripVoicePersonalityBlock,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { getCompanion, patchCompanion } from "../companion-store.js";
import {
  getVoiceTrainingConfig,
  patchVoiceTrainingConfig,
} from "./voice-config-store.js";
import { resolveCompanionBaseSystemPrompt } from "./voice-companion-prompt.js";
import {
  getVoice,
  listVoices,
  setActiveVoice,
} from "./voice-registry-store.js";
import type {
  CompanionPatchRequest,
  VoiceTrainingConfigPatch,
} from "@big-brain/shared";

/** Base agent instructions only — never includes an active voice personality block. */
export function getCompanionBaseSystemPrompt(env: Env): string {
  const config = getVoiceTrainingConfig(env);
  const companion = getCompanion(env);
  const stripped = stripVoicePersonalityBlock(companion.systemPrompt);
  if (stripped) return stripped;
  return resolveCompanionBaseSystemPrompt(env, config);
}

export function resolveActiveVoiceId(env: Env): string | null {
  const registry = listVoices(env);
  const config = getVoiceTrainingConfig(env);
  return resolveActiveVoiceIdForChat(registry, config);
}

/** Prompt sent to the LLM: base + active voice `description` (single personality source). */
export function resolveEffectiveSystemPromptForChat(env: Env): string {
  const base =
    getCompanionBaseSystemPrompt(env).trim() ||
    COMPANION_GLOBAL_BASE_PROMPT;
  const activeId = resolveActiveVoiceId(env);
  const voice = activeId ? getVoice(env, activeId) : undefined;
  const desc = voice?.description?.trim() || STANDARD_VOICE_DESCRIPTION;
  return buildVoiceSystemPrompt(base, desc);
}

export type ActivateVoicePersonalityResult = {
  voice: NonNullable<ReturnType<typeof getVoice>>;
  config: ReturnType<typeof getVoiceTrainingConfig>;
  registry: ReturnType<typeof listVoices>;
  companion: ReturnType<typeof getCompanion>;
};

/** Set active voice; keep `companion.systemPrompt` as base — personality from `voice.description` at chat. */
export function activateVoicePersonality(
  env: Env,
  voiceId: string,
  options?: { adapterMode?: boolean },
): ActivateVoicePersonalityResult {
  const voice = getVoice(env, voiceId);
  if (!voice) throw new Error("Voice not found");
  if (!voice.description?.trim()) {
    throw new Error("Add a personality description before activating this voice.");
  }

  const trainingBefore = getVoiceTrainingConfig(env);
  const base = getCompanionBaseSystemPrompt(env);

  setActiveVoice(env, voiceId);

  const configPatch: VoiceTrainingConfigPatch = {
    activeVoiceId: voiceId,
    companionBaseSystemPrompt: base,
  };

  if (isStandardVoiceId(voiceId)) {
    configPatch.mode = "off";
  } else if (options?.adapterMode && voice.status === "ready") {
    configPatch.mode = "adapter";
    configPatch.adapterRelPath = voice.adapterRelPath;
    configPatch.mergedRelPath = voice.mergedRelPath;
  }

  const config = patchVoiceTrainingConfig(env, configPatch);
  const companionPatch: CompanionPatchRequest = {
    systemPrompt: base,
  };
  if (isStandardVoiceId(voiceId)) {
    companionPatch.defaultMcpServerIds = [];
  }
  const companion = patchCompanion(env, companionPatch);

  return {
    voice: getVoice(env, voiceId)!,
    config,
    registry: listVoices(env),
    companion,
  };
}