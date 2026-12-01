import type { EcanEffectiveConfig, EcanAssuranceProfile, NcpBenchArm } from "@big-brain/shared";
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

export function getEcanEffectiveConfig(env: Env): EcanEffectiveConfig {
  const labEnabled = isEcanLabApiEnabled(env);
  const lab = labEnabled ? readEcanLabSettings(env) : {};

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
    sources: {
      ecanReference: ecanRef.source,
      compactCompiler: compact.source,
      assuranceProfile: profile.source,
      ncpBenchmarkMode: bench.source,
    },
  };
}