import type { EcanEffectiveConfig, EcanHostSettings } from "@big-brain/shared";
import {
  assurancePresets,
  mergeEcanEffectiveConfig,
  resolveAssurancePolicy,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { isEcanLabApiEnabled, readEcanLabSettings } from "./ecan-lab-store.js";

function envChatPromptDebug(): boolean {
  const v = process.env.BB_ECAN_CHAT_PROMPT_DEBUG?.trim().toLowerCase();
  return v === "1" || v === "true";
}

function envToolResultOffload(
  ecanReferenceOn: boolean,
): import("@big-brain/shared").EcanToolResultOffloadMode {
  const raw = process.env.BB_ECAN_TOOL_RESULT_OFFLOAD?.trim().toLowerCase();
  if (raw === "inline" || raw === "pointer" || raw === "hybrid") return raw;
  return ecanReferenceOn ? "hybrid" : "inline";
}

function envHostSettings(env: Env): EcanHostSettings {
  const ecanReference = env.BB_ECAN_REFERENCE !== false;
  return {
    ecanReference,
    compactCompiler: env.BB_COMPACT_COMPILER === true,
    assuranceProfile: env.BB_ECAN_ASSURANCE_PROFILE ?? "standard",
    ncpBenchmarkMode: env.BB_NCP_BENCHMARK_MODE === true,
    chatPromptDebug: envChatPromptDebug(),
    toolResultOffload: envToolResultOffload(ecanReference),
  };
}

function readHostSettings(env: Env): EcanHostSettings {
  const hostSettingsEnabled = isEcanLabApiEnabled(env);
  if (!hostSettingsEnabled) return {};
  try {
    return readEcanLabSettings(env);
  } catch {
    return {};
  }
}

export function getEcanEffectiveConfig(env: Env): EcanEffectiveConfig {
  const hostSettingsEnabled = isEcanLabApiEnabled(env);
  const envSettings = envHostSettings(env);
  const host = readHostSettings(env);

  const assuranceSource = host.assurancePolicy || host.assuranceProfile ? "host" : "env";
  let assurancePolicy = resolveAssurancePolicy({
    assurancePolicy: host.assurancePolicy,
    assuranceProfile:
      host.assuranceProfile ?? envSettings.assuranceProfile ?? "standard",
    defaultProfile: "standard",
  });

  const merged = mergeEcanEffectiveConfig({
    hostSettingsEnabled,
    host,
    env: envSettings,
    assurancePolicy,
    assuranceProfileSource: assuranceSource,
  });

  if (!merged.ecanReference) {
    assurancePolicy = { ...assurancePresets.baseline };
  }

  const ecanReference = merged.ecanReference;
  const compactCompiler = merged.compactCompiler && ecanReference;
  const assuranceProfile = ecanReference ? assurancePolicy.id : assurancePresets.baseline.id;

  return {
    ...merged,
    ecanReference,
    compactCompiler,
    assuranceProfile,
    assurancePolicy,
  };
}