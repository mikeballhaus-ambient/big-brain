/**
 * Compose file list + env for dev `llm` when voice-config requests adapter/merged overlays.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VOICE_LORA_MODULE_NAME = "voice";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const composeDir = path.join(repoRoot, "runtime/compose");

export function resolveHostDataDir() {
  const override = process.env.BB_HOST_DATA_DIR?.trim();
  if (override) return override;
  return path.join(composeDir, "..", "..", "data");
}

export function loadVoiceConfig(dataDir) {
  const p = path.join(dataDir, "training", "voice-config.json");
  if (!existsSync(p)) {
    return { mode: "off", adapterRelPath: "models/lora-companion-voice", mergedRelPath: "models/companion-voice-merged" };
  }
  return JSON.parse(readFileSync(p, "utf8"));
}

export function dirHasAdapter(dataDir, rel) {
  const dir = path.join(dataDir, rel);
  if (!existsSync(dir)) return false;
  return (
    existsSync(path.join(dir, "adapter_config.json")) ||
    existsSync(path.join(dir, "adapter_model.safetensors"))
  );
}

export function dirHasMerged(dataDir, rel) {
  const dir = path.join(dataDir, rel);
  if (!existsSync(dir)) return false;
  if (!existsSync(path.join(dir, "config.json"))) return false;
  return (
    existsSync(path.join(dir, "model.safetensors")) ||
    existsSync(path.join(dir, "model-00001-of-00001.safetensors")) ||
    existsSync(path.join(dir, "model.safetensors.index.json"))
  );
}

/** @param {string} dataDir — API `DATA_DIR` (in-container path); overlay checks use this. */
export function devLlmComposePlan(dataDir) {
  const voice = loadVoiceConfig(dataDir);
  const files = ["compose.yml", "compose.dev.yml"];
  const childEnv = {
    ...process.env,
    HOST_DATA_DIR: resolveHostDataDir(),
  };

  if (voice.mode === "merged" && dirHasMerged(dataDir, voice.mergedRelPath)) {
    files.push("compose.voice-llm.yml");
    childEnv.BB_VOICE_MERGED_REL = voice.mergedRelPath.replace(/\\/g, "/");
    delete childEnv.BB_VLLM_LORA_MODULE;
  } else if (voice.mode === "adapter" && dirHasAdapter(dataDir, voice.adapterRelPath)) {
    files.push("compose.voice-lora.yml");
    delete childEnv.BB_VOICE_MERGED_REL;
    const rel = voice.adapterRelPath.replace(/\\/g, "/");
    childEnv.BB_VLLM_LORA_MODULE = `${VOICE_LORA_MODULE_NAME}=/data/${rel}`;
  } else {
    delete childEnv.BB_VOICE_MERGED_REL;
    delete childEnv.BB_VLLM_LORA_MODULE;
  }

  return { files, childEnv, mode: voice.mode };
}

export { composeDir, repoRoot };