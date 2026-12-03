import type {
  EcanEffectiveConfig,
  EcanAssuranceProfile,
  EcanToolResultOffloadMode,
  NcpBenchArm,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { isEcanLabApiEnabled, readEcanLabSettings } from "./ecan-lab-store.js";

function pick<T>(
  envVal: T,
  labVal: T | undefined,
  labEnabled: boolean,
): { value: T; source: "env" | "lab" } {
  if (labEnabled && labVal !== undefined) {
    return { value: labVal, source: "lab" };
  }
  return { value: envVal, source: "env" };
}

function envChatPromptDebug(): boolean {
  const v = process.env.BB_ECAN_CHAT_PROMPT_DEBUG?.trim().toLowerCase();
  return v === "1" || v === "true";
}

function envToolResultOffload(
  ecanReferenceOn: boolean,
): EcanToolResultOffloadMode {
  const raw = process.env.BB_ECAN_TOOL_RESULT_OFFLOAD?.trim().toLowerCase();
  if (raw === "inline" || raw === "pointer" || raw === "hybrid") return raw;
  return ecanReferenceOn ? "hybrid" : "inline";
}

export function getEcanEffectiveConfig(env: Env): EcanEffectiveConfig {
  const labEnabled = isEcanLabApiEnabled(env);
  let lab: import("@big-brain/shared").EcanLabSettings = {};
  if (labEnabled) {
    try {
      lab = readEcanLabSettings(env);
    } catch {
      // Unit tests / early boot without initDb — env-only merge.
      lab = {};
    }
  }

  const ecanRef = pick(
    env.BB_ECAN_REFERENCE !== false,
    lab.ecanReference,
    labEnabled,
  );
  const compact = pick(
    env.BB_COMPACT_COMPILER === true,
    lab.compactCompiler,
    labEnabled,
  );
  const profile = pick(
    (env.BB_ECAN_ASSURANCE_PROFILE ?? "standard") as EcanAssuranceProfile,
    lab.assuranceProfile,
    labEnabled,
  );
  const bench = pick(
    env.BB_NCP_BENCHMARK_MODE === true,
    lab.ncpBenchmarkMode,
    labEnabled,
  );
  const promptDebug = pick(
    envChatPromptDebug(),
    lab.chatPromptDebug,
    labEnabled,
  );
  const offload = pick(
    envToolResultOffload(ecanRef.value),
    lab.toolResultOffload,
    labEnabled,
  );

  const defaultArm: NcpBenchArm | null | undefined =
    labEnabled && lab.defaultNcpBenchArm !== undefined
      ? lab.defaultNcpBenchArm
      : undefined;

  return {
    labEnabled,
    ecanReference: ecanRef.value,
    compactCompiler: compact.value && ecanRef.value,
    assuranceProfile: ecanRef.value ? profile.value : "baseline",
    ncpBenchmarkMode: bench.value,
    defaultNcpBenchArm: defaultArm ?? null,
    chatApplyDefaultBenchArm: Boolean(lab.chatApplyDefaultBenchArm),
    chatPromptDebug: promptDebug.value,
    toolResultOffload: offload.value,
    sources: {
      ecanReference: ecanRef.source,
      compactCompiler: compact.source,
      assuranceProfile: profile.source,
      ncpBenchmarkMode: bench.source,
      chatPromptDebug: promptDebug.source,
      toolResultOffload: offload.source,
    },
  };
}