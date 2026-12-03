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
import {
  composeStartLlm,
  llmContainerMatchesVoicePlan,
} from "./llm-compose.js";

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

async function waitForPreferredModel(
  env: Env,
  maxSeconds: number,
): Promise<boolean> {
  const preferred = preferredLlmModelId(env);
  for (let i = 0; i < maxSeconds; i++) {
    const probe = await probeLlm(env.LLM_URL);
    const models = loadedModels(probe);
    if (probe.ok && models.includes(preferred)) {
      return true;
    }
    await sleep(1000);
  }
  return false;
}

/** True when llm-chat compose overlays must be recreated to match voice-config. */
export async function needsVoiceOverlayAlignment(env: Env): Promise<boolean> {
  return !(await llmContainerMatchesVoicePlan(env));
}

/**
 * After `npm run dev:infra`, only recreate llm-chat when the **container argv** does not match
 * voice-config. Do not recreate just because LoRA is not listed on /v1/models yet (dev:infra already started the right overlay).
 */
export async function ensureLlmVoiceOverlayOnBoot(
  env: Env,
  log: FastifyBaseLogger,
): Promise<void> {
  if (!env.ORCHESTRATION_ENABLED) return;

  try {
    const voice = getVoiceTrainingConfig(env);
    const artifacts = voiceArtifactsReady(env);
    const overlayOk = await llmContainerMatchesVoicePlan(env);

    const mustRecreate =
      voice.mode === "off"
        ? false
        : artifacts
          ? !overlayOk
          : false;

    if (voice.mode === "off" && !overlayOk) {
      log.info(
        "Voice mode is off but llm-chat still has a personality overlay — leaving container as-is (use Runtime → restart LLM to apply base model)",
      );
    }

    if (mustRecreate) {
      const reason =
        voice.mode === "off"
          ? "Voice off but llm-chat still has personality overlay"
          : "Configured personality requires LLM overlay";
      log.info(
        { mode: voice.mode, preferredModel: preferredLlmModelId(env) },
        `${reason} — recreating llm container`,
      );
      invalidateLlmModelCache();
      await composeStartLlm(env);

      const ready = await waitForPreferredModel(env, 180);
      if (!ready && voice.mode !== "off") {
        log.warn(
          "LLM started with personality overlay but preferred model not listed yet — check Settings → Runtime",
        );
        return;
      }

      invalidateLlmModelCache();
      const { latencyMs } = await warmupLlmChat(env);
      log.info(
        { latencyMs },
        "LLM warmup completed after personality overlay align",
      );
      return;
    }

    if (voice.mode !== "off" && artifacts) {
      const probe = await probeLlm(env.LLM_URL);
      const models = loadedModels(probe);
      const preferred = preferredLlmModelId(env);
      if (probe.ok && !models.includes(preferred)) {
        const ready = await waitForPreferredModel(env, 120);
        if (!ready) {
          log.warn(
            { preferred, models },
            "Preferred LLM model not listed after wait — chat may fall back to base model",
          );
        }
      }
    } else if (voice.mode === "off" && overlayOk) {
      const probe = await probeLlm(env.LLM_URL);
      const models = loadedModels(probe);
      if (probe.ok && models.includes(VOICE_LORA_MODULE_NAME)) {
        log.warn(
          "Unexpected voice LoRA listed while voice mode is off — restart LLM from Settings → Runtime if chat model is wrong",
        );
      }
    }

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
  } catch (err) {
    log.warn(
      { err },
      "LLM personality overlay align on boot failed — restart LLM from Settings → Runtime",
    );
  }
}