import type { VoiceTrainingConfig } from "./training.js";
import type { VoiceRegistry } from "./voices.js";
import { DEFAULT_STANDARD_VOICE_ID } from "./voice-defaults.js";

export const ACTIVE_PERSONALITY_STANDARD_LABEL = "Standard voice";

export function isStandardVoiceId(id: string | null | undefined): boolean {
  return id === DEFAULT_STANDARD_VOICE_ID;
}

/**
 * Personality applied in the UI (Agent, chat header): merged weights use training config;
 * otherwise the voice registry is authoritative.
 */
export function resolveAppliedActiveVoiceId(
  voices: Pick<VoiceRegistry, "activeVoiceId"> | null | undefined,
  config: Pick<VoiceTrainingConfig, "mode" | "activeVoiceId"> | null | undefined,
): string | null {
  if (config?.mode === "merged" && config.activeVoiceId) {
    return config.activeVoiceId;
  }
  return voices?.activeVoiceId ?? config?.activeVoiceId ?? null;
}

/** Chat system prompt / API: registry first, then training config fallback. */
export function resolveActiveVoiceIdForChat(
  voices: Pick<VoiceRegistry, "activeVoiceId">,
  config: Pick<VoiceTrainingConfig, "activeVoiceId">,
): string | null {
  return voices.activeVoiceId ?? config.activeVoiceId ?? null;
}

export function activePersonalityLabel(
  voices: VoiceRegistry | null | undefined,
  config: VoiceTrainingConfig | null | undefined,
): string {
  const activeId = resolveAppliedActiveVoiceId(voices, config);
  if (!activeId || isStandardVoiceId(activeId)) {
    return ACTIVE_PERSONALITY_STANDARD_LABEL;
  }
  const voice = voices?.voices.find((v) => v.id === activeId);
  return voice?.name ?? ACTIVE_PERSONALITY_STANDARD_LABEL;
}

/** Runtime card hint when trained weights drive inference. */
export function voiceTrainingModeHint(mode: VoiceTrainingConfig["mode"]): string {
  switch (mode) {
    case "merged":
      return "Trained merged weights";
    case "adapter":
      return "Trained LoRA adapter";
    default:
      return "Prompt-only personality";
  }
}