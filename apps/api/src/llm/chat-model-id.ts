import type { Env } from "../env.js";
import { probeLlm } from "../probes.js";
import { getRuntimeConfig } from "../runtime-config-store.js";
import { getVoiceTrainingConfig } from "../training/voice-config-store.js";

/** vLLM `--lora-modules` name when `voice-config.mode` is `adapter`. */
export const VOICE_LORA_MODULE_NAME = "voice";

let loadedModelsCache: { at: number; ids: string[] } | null = null;
const LOADED_MODELS_CACHE_MS = 15_000;

export function invalidateLlmModelCache(): void {
  loadedModelsCache = null;
}

/** Configured chat model (voice LoRA, merged id, or manifest base) — may not be loaded in vLLM. */
export function preferredLlmModelId(env: Env): string {
  const voice = getVoiceTrainingConfig(env);
  if (voice.mode === "adapter") return VOICE_LORA_MODULE_NAME;
  if (voice.mode === "merged") {
    return getRuntimeConfig(env).activeChatModelId;
  }
  return getRuntimeConfig(env).activeChatModelId;
}

/** @deprecated Use `preferredLlmModelId` or `resolveLlmModelId`. */
export function activeLlmModelId(env: Env): string {
  return preferredLlmModelId(env);
}

export async function listLoadedLlmModelIds(env: Env): Promise<string[]> {
  const now = Date.now();
  if (
    loadedModelsCache &&
    now - loadedModelsCache.at < LOADED_MODELS_CACHE_MS
  ) {
    return loadedModelsCache.ids;
  }
  const probe = await probeLlm(env.LLM_URL);
  const ids =
    probe.ok && "models" in probe && probe.models ? probe.models : [];
  loadedModelsCache = { at: now, ids };
  return ids;
}

export type ResolvedLlmModel = {
  modelId: string;
  preferredId: string;
  /** Set when vLLM does not expose the configured personality/base id. */
  fallbackFrom?: string;
};

/**
 * Picks an OpenAI `model` id that exists on the running llm service.
 * If Personality is set to adapter but LoRA is not loaded yet (overlay still starting), uses the manifest base model.
 */
export async function resolveLlmModelId(env: Env): Promise<ResolvedLlmModel> {
  const preferred = preferredLlmModelId(env);
  const loaded = await listLoadedLlmModelIds(env);
  if (loaded.length === 0) {
    return { modelId: preferred, preferredId: preferred };
  }
  if (loaded.includes(preferred)) {
    return { modelId: preferred, preferredId: preferred };
  }
  const base = getRuntimeConfig(env).activeChatModelId;
  if (loaded.includes(base)) {
    return { modelId: base, preferredId: preferred, fallbackFrom: preferred };
  }
  const first = loaded[0];
  if (first) {
    return { modelId: first, preferredId: preferred, fallbackFrom: preferred };
  }
  return { modelId: preferred, preferredId: preferred };
}