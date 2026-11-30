import path from "node:path";
import { spawn } from "node:child_process";
import { composeDir } from "../lib/repo-root.js";
import { composeHostDataDir } from "../lib/compose-host-data-dir.js";
import type { Env } from "../env.js";
import { getVoiceTrainingConfig } from "../training/voice-config-store.js";
import { dirHasAdapter, dirHasMergedModel } from "../training/voice-registry-store.js";
import { VOICE_LORA_MODULE_NAME } from "../llm/chat-model-id.js";

function composeFileArgs(env: Env): string[] {
  const files = ["compose.yml", "compose.dev.yml"];
  const voice = getVoiceTrainingConfig(env);
  if (voice.mode === "merged") files.push("compose.voice-llm.yml");
  if (voice.mode === "adapter") files.push("compose.voice-lora.yml");
  return files.flatMap((f) => ["-f", f]);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function runCompose(
  args: string[],
  env: Env,
  opts?: { captureStdout?: boolean },
): Promise<{ code: number; stderr: string; stdout: string }> {
  if (!env.ORCHESTRATION_ENABLED) {
    return Promise.resolve({
      code: 1,
      stderr: "Orchestration disabled (set ORCHESTRATION_ENABLED=true)",
      stdout: "",
    });
  }

  const cwd = composeDir();
  const fileArgs = composeFileArgs(env);
  const voice = getVoiceTrainingConfig(env);

  return new Promise((resolve) => {
    const stderr: string[] = [];
    const childEnv = { ...process.env };
    childEnv.HOST_DATA_DIR = composeHostDataDir(env);
    if (voice.mode === "merged") {
      childEnv.BB_VOICE_MERGED_REL = voice.mergedRelPath.replace(/\\/g, "/");
      delete childEnv.BB_VLLM_LORA_MODULE;
    } else if (voice.mode === "adapter") {
      delete childEnv.BB_VOICE_MERGED_REL;
      const rel = voice.adapterRelPath.replace(/\\/g, "/");
      childEnv.BB_VLLM_LORA_MODULE = `${VOICE_LORA_MODULE_NAME}=/data/${rel}`;
    } else {
      delete childEnv.BB_VOICE_MERGED_REL;
      delete childEnv.BB_VLLM_LORA_MODULE;
    }
    const stdout: string[] = [];
    const child = spawn(
      "docker",
      ["compose", ...fileArgs, "--profile", "app", ...args],
      {
        cwd,
        env: childEnv,
        stdio: ["ignore", opts?.captureStdout ? "pipe" : "ignore", "pipe"],
      },
    );
    child.stderr?.on("data", (c: Buffer) => stderr.push(c.toString()));
    child.stdout?.on("data", (c: Buffer) => stdout.push(c.toString()));
    child.on("close", (code) => {
      resolve({ code: code ?? 1, stderr: stderr.join(""), stdout: stdout.join("") });
    });
    child.on("error", (err) => {
      resolve({ code: 1, stderr: err.message, stdout: "" });
    });
  });
}

function assertMergedVoiceArtifacts(env: Env): void {
  const voice = getVoiceTrainingConfig(env);
  if (voice.mode !== "merged") return;
  const mergedAbs = path.join(env.DATA_DIR, voice.mergedRelPath);
  if (!dirHasMergedModel(mergedAbs)) {
    throw new Error(
      `Merged voice weights not found at ${voice.mergedRelPath}. Run Install on Personality, then save Agent again.`,
    );
  }
}

function assertAdapterVoiceArtifacts(env: Env): void {
  const voice = getVoiceTrainingConfig(env);
  if (voice.mode !== "adapter") return;
  const adapterAbs = path.join(env.DATA_DIR, voice.adapterRelPath);
  if (!dirHasAdapter(adapterAbs)) {
    throw new Error(
      `Voice adapter not found at ${voice.adapterRelPath}. Finish Train + Install on Personality, then save Agent again.`,
    );
  }
}

export async function composeStartLlm(env: Env): Promise<void> {
  assertMergedVoiceArtifacts(env);
  assertAdapterVoiceArtifacts(env);
  const { code, stderr } = await runCompose(
    ["up", "-d", "--force-recreate", "llm-chat"],
    env,
  );
  if (code !== 0) {
    throw new Error(stderr.trim() || `docker compose exited ${code}`);
  }
}

export async function composeStopLlm(env: Env): Promise<void> {
  const stop = await runCompose(["stop", "-t", "30", "llm-chat"], env);
  if (stop.code !== 0 && !stop.stderr.includes("No such container")) {
    throw new Error(stop.stderr.trim() || `docker compose stop exited ${stop.code}`);
  }
  const rm = await runCompose(["rm", "-f", "-s", "-v", "llm-chat"], env);
  if (rm.code !== 0 && !rm.stderr.includes("No such container")) {
    throw new Error(rm.stderr.trim() || `docker compose rm exited ${rm.code}`);
  }
  await sleep(5_000);
}

/** Container state for startup failure detection (exited OOM, etc.). */
export async function getLlmContainerState(
  env: Env,
): Promise<"running" | "exited" | "not_created" | "unknown"> {
  if (!env.ORCHESTRATION_ENABLED) return "unknown";
  const { code, stdout } = await runCompose(
    ["ps", "-a", "--format", "json", "llm-chat"],
    env,
    { captureStdout: true },
  );
  const line = stdout
    .trim()
    .split("\n")
    .find((l) => l.includes('"Service"') || l.includes("llm-chat"));
  if (code !== 0 || !line) return "not_created";
  try {
    const row = JSON.parse(line) as { State?: string; Status?: string };
    const state = `${row.State ?? ""} ${row.Status ?? ""}`.toLowerCase();
    if (state.includes("running") || state.includes("up ")) return "running";
    if (state.includes("exited") || state.includes("dead")) return "exited";
    return "unknown";
  } catch {
    return "unknown";
  }
}