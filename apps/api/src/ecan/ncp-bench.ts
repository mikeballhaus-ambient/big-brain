import type { NcpBenchArm } from "@big-brain/shared";
import type { Env } from "../env.js";
import {
  isCompactCompilerEnabled,
  isEcanReferenceEnabled,
  isNcpBenchmarkModeEffective,
} from "./p4-audit.js";

export type PromptProjectionMode = "owm" | "full_history";

export type NcpBenchResolved = {
  arm: NcpBenchArm | "production";
  ecanEnabled: boolean;
  compactCompiler: boolean;
  promptProjection: PromptProjectionMode;
};

export function isNcpBenchmarkMode(env: Env): boolean {
  return isNcpBenchmarkModeEffective(env);
}

export function resolveNcpBench(
  env: Env,
  requestedArm?: NcpBenchArm,
): NcpBenchResolved {
  if (!requestedArm) {
    return {
      arm: "production",
      ecanEnabled: isEcanReferenceEnabled(env),
      compactCompiler: isCompactCompilerEnabled(env),
      promptProjection: isEcanReferenceEnabled(env) ? "owm" : "full_history",
    };
  }

  switch (requestedArm) {
    case "a":
      return {
        arm: "a",
        ecanEnabled: false,
        compactCompiler: false,
        promptProjection: "full_history",
      };
    case "b":
      return {
        arm: "b",
        ecanEnabled: true,
        compactCompiler: false,
        promptProjection: "owm",
      };
    case "c":
      return {
        arm: "c",
        ecanEnabled: true,
        compactCompiler: isCompactCompilerEnabled(env),
        promptProjection: "full_history",
      };
    case "ecan":
      return {
        arm: "ecan",
        ecanEnabled: true,
        compactCompiler: isCompactCompilerEnabled(env),
        promptProjection: "owm",
      };
    default:
      return {
        arm: "production",
        ecanEnabled: isEcanReferenceEnabled(env),
        compactCompiler: isCompactCompilerEnabled(env),
        promptProjection: isEcanReferenceEnabled(env) ? "owm" : "full_history",
      };
  }
}

export function assertBenchArmAllowed(env: Env, arm?: NcpBenchArm): void {
  if (arm && !isNcpBenchmarkMode(env)) {
    throw new Error(
      "ncpBenchArm is only accepted when BB_NCP_BENCHMARK_MODE=1",
    );
  }
}