import {
  COMPANION_GLOBAL_BASE_PROMPT,
  stripVoicePersonalityBlock,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { getCompanion } from "../companion-store.js";
import type { VoiceTrainingConfig } from "@big-brain/shared";
import { getVoice } from "./voice-registry-store.js";

/** Instructions to restore when switching off a trained personality. */
export function resolveCompanionBaseSystemPrompt(
  env: Env,
  config: VoiceTrainingConfig,
): string {
  const stored = config.companionBaseSystemPrompt?.trim();
  if (stored) return stored;

  const current = getCompanion(env).systemPrompt.trim();
  const stripped = stripVoicePersonalityBlock(current);
  if (stripped && stripped !== current) return stripped;

  const activeId = config.activeVoiceId;
  if (activeId) {
    const voice = getVoice(env, activeId);
    const snap = voice?.systemPromptSnapshot?.trim();
    if (snap && snap === current) {
      const fromSnap = stripVoicePersonalityBlock(snap);
      if (fromSnap) return fromSnap;
    }
  }

  return COMPANION_GLOBAL_BASE_PROMPT;
}