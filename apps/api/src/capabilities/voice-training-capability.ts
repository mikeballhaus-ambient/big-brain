import { spawn } from "node:child_process";
import type { Env } from "../env.js";
import { listVoices } from "../training/voice-registry-store.js";

type PersonalityCapability = {
  available: boolean;
  unavailableMessage?: string;
};

let cached: { at: number; value: PersonalityCapability } | null = null;
const CACHE_MS = 60_000;
const TRAIN_IMAGE = "big-brain-train:latest";
const DOCKER_GPU_IMAGE = "nvidia/cuda:12.6.0-base-ubuntu22.04";

function runCommand(
  cmd: string,
  args: string[],
  timeoutMs: number,
): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args);
    let out = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        resolve({ ok: false, out });
      }
    }, timeoutMs);
    child.stdout?.on("data", (c) => {
      out += c.toString();
    });
    child.stderr?.on("data", (c) => {
      out += c.toString();
    });
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok, out });
    };
    child.on("close", (code) => finish(code === 0));
    child.on("error", () => finish(false));
  });
}

function probeNvidiaSmiHost(): Promise<boolean> {
  return runCommand(
    "nvidia-smi",
    ["--query-gpu=name", "--format=csv,noheader"],
    5_000,
  ).then((r) => r.ok && r.out.trim().length > 0);
}

function dockerHasNvidiaRuntime(): Promise<boolean> {
  return runCommand("docker", ["info", "--format", "{{json .Runtimes}}"], 10_000).then(
    (r) => r.ok && r.out.includes("nvidia"),
  );
}

function dockerImageExists(ref: string): Promise<boolean> {
  return runCommand("docker", ["image", "inspect", ref, "--format", "{{.Id}}"], 15_000).then(
    (r) => r.ok,
  );
}

/** Same image as LoRA training — more reliable than a one-off CUDA base pull. */
function probeGpuInTrainImage(): Promise<boolean> {
  return runCommand(
    "docker",
    [
      "run",
      "--rm",
      "--gpus",
      "all",
      TRAIN_IMAGE,
      "python",
      "-c",
      "import torch; assert torch.cuda.is_available(); print('ok')",
    ],
    90_000,
  ).then((r) => r.ok && r.out.includes("ok"));
}

/** Training runs in Docker — GPU may be visible to Docker but not `nvidia-smi` in dev container. */
function probeNvidiaSmiInDocker(): Promise<boolean> {
  return runCommand(
    "docker",
    [
      "run",
      "--rm",
      "--gpus",
      "all",
      DOCKER_GPU_IMAGE,
      "nvidia-smi",
      "--query-gpu=name",
      "--format=csv,noheader",
    ],
    120_000,
  ).then((r) => r.ok && r.out.trim().length > 0);
}

async function probeGpuForTraining(env: Env): Promise<{
  available: boolean;
  reason: "ok" | "no_orchestration" | "no_docker_gpu" | "no_gpu";
}> {
  if (!env.ORCHESTRATION_ENABLED) {
    return { available: false, reason: "no_orchestration" };
  }

  const { voices } = listVoices(env);
  if (voices.some((v) => v.status === "trained" || v.status === "ready")) {
    return { available: true, reason: "ok" };
  }

  if (await probeNvidiaSmiHost()) {
    return { available: true, reason: "ok" };
  }

  if (!(await dockerHasNvidiaRuntime())) {
    return { available: false, reason: "no_gpu" };
  }

  if ((await dockerImageExists(TRAIN_IMAGE)) && (await probeGpuInTrainImage())) {
    return { available: true, reason: "ok" };
  }

  if (await probeNvidiaSmiInDocker()) {
    return { available: true, reason: "ok" };
  }

  return { available: false, reason: "no_docker_gpu" };
}

function messageForReason(
  reason: "no_orchestration" | "no_docker_gpu" | "no_gpu",
): string {
  switch (reason) {
    case "no_orchestration":
      return "Custom voice training is turned off on this Big Brain install. Chat and ingest still work normally.";
    case "no_docker_gpu":
      return "Big Brain could not access an NVIDIA graphics card through Docker. Check Docker Desktop GPU support and the NVIDIA Container Toolkit, then restart Big Brain.";
    case "no_gpu":
      return "Custom voices need an NVIDIA graphics card. We did not detect one on this computer. You can still improve tone under Configure → Agent → Chat style.";
  }
}

export async function getPersonalityCapability(env: Env): Promise<PersonalityCapability> {
  const now = Date.now();
  if (cached && now - cached.at < CACHE_MS) return cached.value;

  const probe = await probeGpuForTraining(env);
  const value: PersonalityCapability = probe.available
    ? { available: true }
    : {
        available: false,
        unavailableMessage: messageForReason(probe.reason as Exclude<typeof probe.reason, "ok">),
      };

  cached = { at: now, value };
  return value;
}

export function clearPersonalityCapabilityCache(): void {
  cached = null;
}