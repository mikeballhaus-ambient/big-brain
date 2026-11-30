import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import {
  ChatModelVariantIdSchema,
  type ChatModelVariantId,
  type RuntimeConfig,
} from "@big-brain/shared";
import type { Env } from "./env.js";
import { loadModelManifest, openAiModelIdForVariant } from "./manifest/load-model-manifest.js";

type Stored = { chatModelVariantId: ChatModelVariantId };

function storePath(dataDir: string): string {
  return path.join(dataDir, "runtime-config.json");
}

function readStored(dataDir: string): Stored {
  const p = storePath(dataDir);
  if (!existsSync(p)) {
    const manifest = loadModelManifest();
    return { chatModelVariantId: manifest.defaultChatVariantId };
  }
  const parsed = JSON.parse(readFileSync(p, "utf8")) as { chatModelVariantId?: unknown };
  return {
    chatModelVariantId: ChatModelVariantIdSchema.parse(
      parsed.chatModelVariantId ?? loadModelManifest().defaultChatVariantId,
    ),
  };
}

function writeStored(dataDir: string, data: Stored): void {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(storePath(dataDir), JSON.stringify(data, null, 2), "utf8");
}

export function getRuntimeConfig(env: Env): RuntimeConfig {
  const manifest = loadModelManifest();
  const stored = readStored(env.DATA_DIR);
  const variant = manifest.chatVariants.find((c) => c.id === stored.chatModelVariantId)
    ?? manifest.chatVariants[0];
  const chatModelId = openAiModelIdForVariant(variant.id);
  return {
    chatModelVariantId: variant.id,
    activeChatModelId: chatModelId,
    activeEmbedModelId: manifest.embed.llmModelId,
    chatGgufPath: undefined,
    embedGgufPath: undefined,
    llmNGpuLayers: 99,
    chatMaxTokens: env.BB_VLLM_MAX_MODEL_LEN,
    embeddingMaxChars: 8000,
    enableThinking: variant.enableThinking ?? false,
  };
}

export function setChatVariant(
  env: Env,
  variantId: ChatModelVariantId,
): RuntimeConfig {
  variantByIdGuard(variantId);
  writeStored(env.DATA_DIR, { chatModelVariantId: variantId });
  return getRuntimeConfig(env);
}

function variantByIdGuard(variantId: ChatModelVariantId): void {
  ChatModelVariantIdSchema.parse(variantId);
  const ok = loadModelManifest().chatVariants.some((c) => c.id === variantId);
  if (!ok) throw new Error(`Variant not in manifest: ${variantId}`);
}