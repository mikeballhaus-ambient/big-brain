/**
 * Compose file list + env for dev `llm` when voice-config requests adapter/merged overlays.
 */
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);

const VOICE_LORA_MODULE_NAME = "voice";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const composeDir = path.join(repoRoot, "runtime/compose");

export function resolveHostDataDir() {
  const override = process.env.BB_HOST_DATA_DIR?.trim();
  if (override) return override;
  return path.join(composeDir, "..", "..", "data");
}

function loadVoiceConfigFromSqlite(dataDir) {
  const dbPath = path.join(dataDir, "db", "big-brain.sqlite");
  if (!existsSync(dbPath)) return null;
  try {
    const Database = require("better-sqlite3");
    const db = new Database(dbPath, { readonly: true, fileMustExist: true });
    const row = db
      .prepare(`SELECT config_json FROM voice_training_config WHERE id = 1`)
      .get();
    db.close();
    if (!row?.config_json) return null;
    return JSON.parse(row.config_json);
  } catch {
    return null;
  }
}

/** Same source as API (`voice_training_config`); JSON is legacy bootstrap only. */
export function loadVoiceConfig(dataDir) {
  const fromDb = loadVoiceConfigFromSqlite(dataDir);
  if (fromDb) return fromDb;
  const p = path.join(dataDir, "training", "voice-config.json");
  if (!existsSync(p)) {
    return {
      mode: "off",
      adapterRelPath: "models/lora-companion-voice",
      mergedRelPath: "models/companion-voice-merged",
    };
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

export const DEV_INFRA_CONTAINERS = [
  "big-brain-chroma-1",
  "big-brain-llm-embed-1",
  "big-brain-llm-chat-1",
];

export function isDockerContainerRunning(name) {
  const r = spawnSync(
    "docker",
    ["inspect", "-f", "{{.State.Running}}", name],
    { encoding: "utf8" },
  );
  return r.status === 0 && r.stdout.trim() === "true";
}

export function devInfraContainersRunning() {
  return DEV_INFRA_CONTAINERS.every((name) => isDockerContainerRunning(name));
}

export function readLlmChatContainerCmd() {
  const r = spawnSync(
    "docker",
    ["inspect", "big-brain-llm-chat-1", "--format", "{{json .Config.Cmd}}"],
    { encoding: "utf8" },
  );
  if (r.status !== 0) return null;
  try {
    const parsed = JSON.parse(r.stdout.trim());
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Running llm-chat argv vs `voice-config.json` + overlay files (not /v1/models). */
export function runningLlmMatchesVoicePlan(dataDir) {
  const cmd = readLlmChatContainerCmd();
  if (!cmd?.length) return false;
  const joined = cmd.join(" ");
  const voice = loadVoiceConfig(dataDir);

  if (voice.mode === "off") {
    return !joined.includes("--enable-lora");
  }

  if (voice.mode === "adapter") {
    if (!dirHasAdapter(dataDir, voice.adapterRelPath)) {
      return !joined.includes("--enable-lora");
    }
    if (!joined.includes("--enable-lora")) return false;
    const rel = voice.adapterRelPath.replace(/\\/g, "/");
    return joined.includes(rel) || joined.includes("voice=/data/");
  }

  if (voice.mode === "merged") {
    if (!dirHasMerged(dataDir, voice.mergedRelPath)) {
      return !joined.includes("/data/");
    }
    const rel = voice.mergedRelPath.replace(/\\/g, "/");
    return joined.includes(`/data/${rel}`) || joined.includes(rel);
  }

  return true;
}

export { composeDir, repoRoot };