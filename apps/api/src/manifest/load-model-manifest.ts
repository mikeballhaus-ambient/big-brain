import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ModelManifestSchema,
  type ChatModelVariant,
  type ChatModelVariantId,
  type ModelManifest,
} from "@big-brain/shared";
import { repoRoot } from "../lib/repo-root.js";

let cached: ModelManifest | null = null;

export function loadModelManifest(): ModelManifest {
  if (cached) return cached;
  const p = path.join(repoRoot(), "runtime", "manifest", "models.json");
  const raw = JSON.parse(readFileSync(p, "utf8")) as unknown;
  cached = ModelManifestSchema.parse(raw);
  return cached;
}

export function variantById(id: ChatModelVariantId): ChatModelVariant {
  const m = loadModelManifest();
  const v = m.chatVariants.find((c) => c.id === id);
  if (!v) throw new Error(`Unknown variant ${id}`);
  return v;
}

/** OpenAI `model` field for vLLM (`--served-model-name` = hf id). */
export function openAiModelIdForVariant(variantId: ChatModelVariantId): string {
  return variantById(variantId).llmModelId;
}