import path from "node:path";
import type { FastifyBaseLogger } from "fastify";
import type { Env } from "../env.js";
import {
  invalidateLlmModelCache,
  preferredLlmModelId,
  VOICE_LORA_MODULE_NAME,
} from "../llm/chat-model-id.js";
import { warmupLlmChat } from "../llm/warmup.js";
import { probeLlm } from "../probes.js";
import { getVoiceTrainingConfig } from "../training/voice-config-store.js";
import {
  dirHasAdapter,
  dirHasMergedModel,
} from "../training/voice-registry-store.js";
import { composeStartLlm } from "./llm-compose.js";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function voiceArtifactsReady(env: Env): boolean {
  const voice = getVoiceTrainingConfig(env);
  if (voice.mode === "adapter") {
    return dirHasAdapter(path.join(env.DATA_DIR, voice.adapterRelPath));
  }
  if (voice.mode === "merged") {
    return dirHasMergedModel(path.join(env.DATA_DIR, voice.mergedRelPath));
  }
  return false;
}

function loadedModels(probe: Awaited<ReturnType<typeof probeLlm>>): string[] {
  return probe.ok && "models" in probe && probe.models ? probe.models : [];
}

/** True when llm-chat compose overlays must be recreated to match voice-config. */
export async function needsVoiceOverlayAlignment(env: Env): Promise<boolean> {
  const voice = getVoiceTrainingConfig(env);
  const probe = await probeLlm(env.LLM_URL);
  const models = loadedModels(probe);
  if (voice.mode === "off") {
    if (!probe.ok) return false;
    return models.includes(VOICE_LORA_MODULE_NAME);
  }

  if (!voiceArtifactsReady(env)) return false;

  const preferred = preferredLlmModelId(env);
  if (!probe.ok) return true;
  return !models.includes(preferred);
}

/**
 * After `npm run dev:infra` (plain llm) or a stale container, recreate llm with voice overlays
 * when voice training config (SQLite `voice_training_config`) is adapter/merged and artifacts exist.
 */
export async function ensureLlmVoiceOverlayOnBoot(
  env: Env,
  log: FastifyBaseLogger,
): Promise<void> {
  if (!env.ORCHESTRATION_ENABLED) return;

  try {
    const needs = await needsVoiceOverlayAlignment(env);
    if (!needs) {
      const probe = await probeLlm(env.LLM_URL);
      if (probe.ok) {
        try {
          const { latencyMs } = await warmupLlmChat(env);
          log.info({ latencyMs }, "LLM warmup completed after API start");
        } catch (err) {
          log.warn(
            { err },
            "LLM warmup after API start failed — first chat may be slow",
          );
        }
      }
      return;
    }

    const voice = getVoiceTrainingConfig(env);
    log.info(
      { mode: voice.mode, preferredModel: preferredLlmModelId(env) },
      "Configured personality requires LLM overlay — recreating llm container",
    );
    invalidateLlmModelCache();
    await composeStartLlm(env);

    let ready = false;
    const preferred = preferredLlmModelId(env);
    for (let i = 0; i < 180; i++) {
      const probe = await probeLlm(env.LLM_URL);
      const models =
        probe.ok && "models" in probe && probe.models ? probe.models : [];
      if (probe.ok && models.includes(preferred)) {
        ready = true;
        break;
      }
      await sleep(1000);
    }

    if (!ready) {
      log.warn(
        "LLM started with personality overlay but preferred model not listed yet — check Settings → Runtime",
      );
      return;
    }

    invalidateLlmModelCache();
    const { latencyMs } = await warmupLlmChat(env);
    log.info({ latencyMs }, "LLM warmup completed after personality overlay align");
  } catch (err) {
    log.warn(
      { err },
      "LLM personality overlay align on boot failed — restart LLM from Settings → Runtime",
    );
  }
}