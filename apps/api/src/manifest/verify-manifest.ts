import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ManifestVerifySchema,
  type ManifestVerify,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { probeLlm } from "../probes.js";
import { getRuntimeConfig } from "../runtime-config-store.js";
import { loadModelManifest } from "./load-model-manifest.js";
import { VOICE_LORA_MODULE_NAME } from "../llm/chat-model-id.js";
import { repoRoot } from "../lib/repo-root.js";
import { getVoiceTrainingConfig } from "../training/voice-config-store.js";

export async function verifyManifest(env: Env): Promise<ManifestVerify> {
  const manifest = loadModelManifest();
  const config = getRuntimeConfig(env);
  const manifestPath = path.join(repoRoot(), "runtime", "manifest", "models.json");
  const llm = await probeLlm(env.LLM_URL);
  const embedProbe = await probeLlm(env.EMBED_URL);
  const modelList = "models" in llm ? llm.models : undefined;
  const loaded = new Set(modelList ?? []);

  const variants = manifest.chatVariants.map((v) => ({
    id: v.id,
    hfModelId: v.hfModelId,
    llmModelId: v.llmModelId,
    active: v.id === config.chatModelVariantId,
    loadedOnLlm: loaded.has(v.llmModelId),
  }));

  const messages: string[] = [];
  if (!llm.ok) {
    messages.push("LLM not reachable — start llm to load chat weights.");
  }
  const activeVariant = variants.find((v) => v.active);
  if (activeVariant && llm.ok && !activeVariant.loadedOnLlm) {
    messages.push(
      `Active chat model ${activeVariant.llmModelId} not reported by /v1/models yet (may still be loading).`,
    );
  }
  if (loaded.size === 0 && llm.ok) {
    messages.push("No models listed on llm — container may be idle.");
  }

  const voice = getVoiceTrainingConfig(env);
  if (voice.mode === "adapter" && llm.ok && !loaded.has(VOICE_LORA_MODULE_NAME)) {
    messages.push(
      `Personality uses LoRA “${VOICE_LORA_MODULE_NAME}” but the running LLM did not load it — chat and ingest use base model “${config.activeChatModelId}”. Restart LLM from Agent (after saving Personality) or switch to Default model voice.`,
    );
  }

  const embedLoaded =
    embedProbe.ok &&
    ("models" in embedProbe
      ? (embedProbe.models ?? []).includes(config.activeEmbedModelId)
      : false);
  const embedNote = env.RAG_EMBED_LOCAL
    ? "RAG_EMBED_LOCAL=1: ingest and chat retrieval use CPU MiniLM (384-dim) in the API — re-ingest after changing embed path."
    : embedLoaded
      ? `Embed service reachable; active model ${config.activeEmbedModelId} loaded on llm-embed.`
      : embedProbe.ok
        ? `Embed service reachable but ${config.activeEmbedModelId} not listed yet (may still be loading).`
        : "Embed service not reachable — start llm-embed (npm run dev:infra) or set RAG_EMBED_LOCAL=1.";
  if (!embedProbe.ok && !env.RAG_EMBED_LOCAL) {
    messages.push(
      "Embed (llm-embed) not reachable — RAG ingest and retrieval need EMBED_URL or RAG_EMBED_LOCAL=1.",
    );
  }

  let manifestReadable = false;
  try {
    readFileSync(manifestPath, "utf8");
    manifestReadable = true;
  } catch {
    messages.push("Could not read models.json on disk.");
  }

  const activeChatLoaded =
    llm.ok && loaded.has(config.activeChatModelId);

  const result: ManifestVerify = {
    ok: manifestReadable && (!llm.ok || activeChatLoaded),
    manifestPath,
    activeChatModelId: config.activeChatModelId,
    activeEmbedModelId: config.activeEmbedModelId,
    llmReachable: llm.ok,
    activeChatLoaded,
    embedNote,
    variants,
    messages,
  };

  return ManifestVerifySchema.parse(result);
}