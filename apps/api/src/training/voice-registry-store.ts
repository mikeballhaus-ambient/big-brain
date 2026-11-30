import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  VoiceAdapterSchema,
  VoiceRegistrySchema,
  voiceDataPaths,
  type VoiceAdapter,
  type VoiceRegistry,
} from "@big-brain/shared";
import type { Env } from "../env.js";

function registryPath(dataDir: string): string {
  return path.join(dataDir, "training", "voices-registry.json");
}

function countJsonlLines(filePath: string): number {
  if (!existsSync(filePath)) return 0;
  return readFileSync(filePath, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean).length;
}

function countVoiceExportLines(exportsDir: string): number {
  if (!existsSync(exportsDir)) return 0;
  let total = 0;
  for (const name of readdirSync(exportsDir)) {
    if (!name.endsWith(".jsonl") || name === "bundle.jsonl" || name === "voice-sft-merged.jsonl")
      continue;
    total += countJsonlLines(path.join(exportsDir, name));
  }
  return total;
}

export function dirHasAdapter(dir: string): boolean {
  if (!existsSync(dir)) return false;
  return (
    existsSync(path.join(dir, "adapter_config.json")) ||
    existsSync(path.join(dir, "adapter_model.safetensors"))
  );
}

export function dirHasMergedModel(dir: string): boolean {
  if (!existsSync(dir)) return false;
  if (!existsSync(path.join(dir, "config.json"))) return false;
  if (existsSync(path.join(dir, "model.safetensors"))) return true;
  if (existsSync(path.join(dir, "model-00001-of-00001.safetensors"))) return true;
  if (existsSync(path.join(dir, "model.safetensors.index.json"))) return true;
  try {
    return readdirSync(dir).some((name) => /^model-\d+-of-\d+\.safetensors$/i.test(name));
  } catch {
    return false;
  }
}

function loadRaw(env: Env): VoiceRegistry {
  const p = registryPath(env.DATA_DIR);
  if (!existsSync(p)) {
    return VoiceRegistrySchema.parse({ activeVoiceId: null, voices: [] });
  }
  return VoiceRegistrySchema.parse(JSON.parse(readFileSync(p, "utf8")));
}

function saveRaw(env: Env, registry: VoiceRegistry): VoiceRegistry {
  const p = registryPath(env.DATA_DIR);
  mkdirSync(path.dirname(p), { recursive: true });
  const parsed = VoiceRegistrySchema.parse(registry);
  writeFileSync(p, JSON.stringify(parsed, null, 2), "utf8");
  return parsed;
}

export function refreshVoiceArtifacts(env: Env, voice: VoiceAdapter): VoiceAdapter {
  const bundleAbs = path.join(env.DATA_DIR, voice.bundleRelPath);
  const adapterAbs = path.join(env.DATA_DIR, voice.adapterRelPath);
  const mergedAbs = path.join(env.DATA_DIR, voice.mergedRelPath);
  const exportsDir = path.join(env.DATA_DIR, voiceDataPaths(voice.id).exportsDir);
  const exampleCount = countJsonlLines(bundleAbs);
  const exportLineCount = countVoiceExportLines(exportsDir);

  let status = voice.status;
  let errorMessage = voice.errorMessage;

  // Disk wins over stale registry (e.g. reload while status was still `training`).
  if (dirHasMergedModel(mergedAbs)) {
    status = "ready";
    errorMessage = undefined;
  } else if (dirHasAdapter(adapterAbs)) {
    status = "trained";
    errorMessage = undefined;
  } else if (voice.status === "training" || voice.status === "installing") {
    return { ...voice, exampleCount, exportLineCount };
  } else if (voice.status === "failed") {
    return { ...voice, exampleCount, exportLineCount };
  } else if (exampleCount > 0) {
    status = "ready_to_train";
    errorMessage = undefined;
  } else {
    status = "draft";
    errorMessage = undefined;
  }

  return VoiceAdapterSchema.parse({
    ...voice,
    status,
    errorMessage,
    exampleCount,
    exportLineCount,
    updatedAt: new Date().toISOString(),
  });
}

export function listVoices(env: Env): VoiceRegistry {
  const raw = loadRaw(env);
  const voices = raw.voices.map((v) => refreshVoiceArtifacts(env, v));
  return saveRaw(env, { ...raw, voices });
}

export function getVoice(env: Env, id: string): VoiceAdapter | undefined {
  return listVoices(env).voices.find((v) => v.id === id);
}

export function upsertPresetVoice(
  env: Env,
  id: string,
  name: string,
  description?: string,
): VoiceAdapter {
  const registry = listVoices(env);
  const existing = registry.voices.find((v) => v.id === id);
  if (existing) {
    const patch: Partial<Pick<VoiceAdapter, "name" | "description">> = {};
    if (name.trim() && existing.name !== name.trim()) patch.name = name.trim();
    const desc = description?.trim();
    if (desc && !existing.description?.trim()) patch.description = desc;
    if (Object.keys(patch).length > 0) {
      return patchVoice(env, id, patch)!;
    }
    return existing;
  }
  const paths = voiceDataPaths(id);
  const now = new Date().toISOString();
  const voice = VoiceAdapterSchema.parse({
    id,
    name: name.trim(),
    status: "draft",
    createdAt: now,
    updatedAt: now,
    description: description?.trim() || undefined,
    bundleRelPath: paths.bundleRelPath,
    adapterRelPath: paths.adapterRelPath,
    mergedRelPath: paths.mergedRelPath,
    exampleCount: 0,
    exportLineCount: 0,
  });
  mkdirSync(path.join(env.DATA_DIR, paths.exportsDir), { recursive: true });
  const next = saveRaw(env, {
    ...registry,
    voices: [...registry.voices, voice],
  });
  return next.voices.find((v) => v.id === id)!;
}

export function createVoice(env: Env, name: string): VoiceAdapter {
  const registry = listVoices(env);
  const id = randomUUID();
  const paths = voiceDataPaths(id);
  const now = new Date().toISOString();
  const voice = VoiceAdapterSchema.parse({
    id,
    name: name.trim(),
    status: "draft",
    createdAt: now,
    updatedAt: now,
    bundleRelPath: paths.bundleRelPath,
    adapterRelPath: paths.adapterRelPath,
    mergedRelPath: paths.mergedRelPath,
    exampleCount: 0,
    exportLineCount: 0,
  });
  mkdirSync(path.join(env.DATA_DIR, paths.exportsDir), { recursive: true });
  const next = saveRaw(env, {
    ...registry,
    voices: [...registry.voices, voice],
  });
  return next.voices.find((v) => v.id === id)!;
}

export function patchVoice(
  env: Env,
  id: string,
  patch: Partial<
    Pick<
      VoiceAdapter,
      "status" | "errorMessage" | "name" | "systemPromptSnapshot" | "description"
    >
  >,
): VoiceAdapter | undefined {
  const registry = listVoices(env);
  const idx = registry.voices.findIndex((v) => v.id === id);
  if (idx < 0) return undefined;
  const updated = {
    ...registry.voices[idx]!,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  const voices = [...registry.voices];
  voices[idx] = refreshVoiceArtifacts(env, updated);
  saveRaw(env, { ...registry, voices });
  return voices[idx];
}

export function setActiveVoice(env: Env, id: string | null): VoiceRegistry {
  const registry = listVoices(env);
  if (id !== null && !registry.voices.some((v) => v.id === id)) {
    throw new Error("Voice not found");
  }
  return saveRaw(env, { ...registry, activeVoiceId: id });
}

export function voiceExportsDir(env: Env, voiceId: string): string {
  return path.join(env.DATA_DIR, voiceDataPaths(voiceId).exportsDir);
}

/** Best-effort delete; Docker train may leave root-owned files (EACCES). */
export function removeVoiceArtifacts(env: Env, voiceId: string): string[] {
  const warnings: string[] = [];
  const trainingDir = path.join(env.DATA_DIR, "training", "voices", voiceId);
  const modelsDir = path.join(env.DATA_DIR, "models", "voices", voiceId);
  for (const dir of [trainingDir, modelsDir]) {
    if (!existsSync(dir)) continue;
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      warnings.push(
        `Could not remove ${path.relative(env.DATA_DIR, dir)} (${msg}). ` +
          "If training ran in Docker, run: sudo chown -R $(id -u):$(id -g) data/models data/training",
      );
    }
  }
  return warnings;
}

export type DeleteVoiceResult = {
  registry: VoiceRegistry;
  warnings: string[];
};

export function deleteVoice(env: Env, id: string): DeleteVoiceResult | undefined {
  const registry = loadRaw(env);
  if (!registry.voices.some((v) => v.id === id)) return undefined;

  const warnings = removeVoiceArtifacts(env, id);
  const activeVoiceId = registry.activeVoiceId === id ? null : registry.activeVoiceId;
  const voices = registry.voices.filter((v) => v.id !== id);
  const next = saveRaw(env, { activeVoiceId, voices });
  return { registry: next, warnings };
}