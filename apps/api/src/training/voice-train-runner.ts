import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Env } from "../env.js";
import { composeHostDataDir } from "../lib/compose-host-data-dir.js";
import { composeDir, repoRoot } from "../lib/repo-root.js";
import { dirHasMergedModel } from "./voice-registry-store.js";
import {
  parseVoiceTrainLine,
  type VoiceTrainProgressPayload,
} from "./voice-train-progress.js";

export type VoiceTrainProgress = VoiceTrainProgressPayload;

export type VoiceDockerTrainResult = {
  ok: boolean;
  cancelled?: boolean;
  stdout: string;
  stderr: string;
};

type ActiveVoiceDockerJob = {
  voiceId: string;
  service: "train" | "train-merge";
  child: ChildProcess;
  logFollower: ChildProcess | null;
  container: string | null;
  cancelled: boolean;
};

let activeVoiceDockerJob: ActiveVoiceDockerJob | null = null;

function workerImageForService(service: "train" | "train-merge"): string {
  return service === "train" ? "big-brain-train:latest" : "big-brain-train-merge:latest";
}

function forceStopRunningWorkers(service: "train" | "train-merge"): string[] {
  const stopped: string[] = [];
  for (const name of runningContainersForImage(workerImageForService(service))) {
    try {
      execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
      stopped.push(name);
    } catch {
      // ignore
    }
  }
  return stopped;
}

/** Stop in-process compose job and/or running train/merge containers for this voice. */
export function cancelVoiceDockerJob(
  voiceId: string,
  service: "train" | "train-merge",
): { stopped: boolean; containerNames: string[] } {
  const containerNames: string[] = [];

  if (
    activeVoiceDockerJob &&
    activeVoiceDockerJob.voiceId === voiceId &&
    activeVoiceDockerJob.service === service
  ) {
    activeVoiceDockerJob.cancelled = true;
    activeVoiceDockerJob.logFollower?.kill("SIGTERM");
    if (activeVoiceDockerJob.container) {
      removeTrainContainer(activeVoiceDockerJob.container);
      containerNames.push(activeVoiceDockerJob.container);
    }
    try {
      activeVoiceDockerJob.child.kill("SIGTERM");
    } catch {
      // ignore
    }
    setTimeout(() => {
      try {
        activeVoiceDockerJob?.child.kill("SIGKILL");
      } catch {
        // ignore
      }
    }, 3_000);
  }

  containerNames.push(...forceStopRunningWorkers(service));
  return { stopped: containerNames.length > 0, containerNames };
}

export function getActiveVoiceDockerJob(): {
  voiceId: string;
  service: "train" | "train-merge";
} | null {
  if (!activeVoiceDockerJob) return null;
  return {
    voiceId: activeVoiceDockerJob.voiceId,
    service: activeVoiceDockerJob.service,
  };
}

export function runVoiceNpmScript(
  script: string,
  env: Env,
  extraEnv: Record<string, string>,
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const child = spawn("npm", ["run", script], {
      cwd: repoRoot(),
      env: { ...process.env, DATA_DIR: env.DATA_DIR, ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout?.on("data", (c) => stdout.push(c.toString()));
    child.stderr?.on("data", (c) => stderr.push(c.toString()));
    child.on("close", (code) => {
      resolve({
        ok: code === 0,
        stdout: stdout.join(""),
        stderr: stderr.join(""),
      });
    });
    child.on("error", (err) => {
      resolve({ ok: false, stdout: "", stderr: err.message });
    });
  });
}

/** `docker compose run -T` does not attach container stdout — only compose status lines. */
const COMPOSE_CONTAINER_CREATED =
  /\bContainer\s+(?<name>\S+)\s+(?<state>Created|Started)\b/;

function pipeTrainLogs(
  service: "train" | "train-merge",
  onProgress: ((update: VoiceTrainProgress) => void) | undefined,
  tail: string[],
  onRawLine?: (line: string) => void,
  max = 200,
): (chunk: Buffer) => void {
  let partial = "";
  let lastEmit = 0;
  return (buf) => {
    partial += buf.toString();
    const lines = partial.split("\n");
    partial = lines.pop() ?? "";
    for (const line of lines) {
      tail.push(line);
      if (tail.length > max) tail.shift();
      onRawLine?.(line);
      const update = parseVoiceTrainLine(line, service);
      if (!update || !onProgress) continue;
      const now = Date.now();
      const hasStep = update.step !== undefined;
      if (now - lastEmit < 350 && !hasStep && update.phase === "setup") continue;
      lastEmit = now;
      onProgress(update);
    }
  };
}

function startDockerLogFollow(
  container: string,
  service: "train" | "train-merge",
  onProgress: ((update: VoiceTrainProgress) => void) | undefined,
  tail: string[],
): ChildProcess {
  const child = spawn("docker", ["logs", "-f", "--since", "0s", container], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const onChunk = pipeTrainLogs(service, onProgress, tail);
  child.stdout?.on("data", onChunk);
  child.stderr?.on("data", onChunk);
  return child;
}

function parseComposeCreatedContainerId(composeOutput: string): string | null {
  const m = composeOutput.match(/Container (big-brain-\S+) Created/);
  return m?.[1] ?? null;
}

function removeTrainContainer(name: string | null): void {
  if (!name) return;
  try {
    execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
  } catch {
    // already removed (--rm) or never started
  }
}

function runningContainersForImage(image: string): string[] {
  try {
    const out = execFileSync(
      "docker",
      [
        "ps",
        "--filter",
        `ancestor=${image}`,
        "--filter",
        "status=running",
        "--format",
        "{{.Names}}",
      ],
      { encoding: "utf8" },
    );
    return out
      .trim()
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function persistVoiceJobLog(
  env: Env,
  voiceId: string,
  kind: "train" | "install",
  log: string,
): void {
  const dir = path.join(env.DATA_DIR, "training/voices", voiceId, "logs");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${kind}-last.log`), log.slice(-512_000), "utf8");
}

function logLooksLikePythonFailure(log: string): boolean {
  return /traceback \(most recent call last\)/i.test(log);
}

function appendContainerLogsIfPresent(
  composeOutput: string,
  knownContainer: string | null,
): string {
  const id = knownContainer ?? parseComposeCreatedContainerId(composeOutput);
  if (!id) return composeOutput;
  try {
    const logs = execFileSync("docker", ["logs", id], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    });
    return `${composeOutput}\n${logs}`.trim();
  } catch {
    return composeOutput;
  } finally {
    removeTrainContainer(id);
  }
}

export function runVoiceDockerTrain(
  env: Env,
  voiceId: string,
  adapterRel: string,
  bundleRel: string,
  service: "train" | "train-merge",
  onProgress?: (update: VoiceTrainProgress) => void,
): Promise<VoiceDockerTrainResult> {
  const dataDir = env.DATA_DIR;
  const adapterAbs = `/data/${adapterRel.replace(/\\/g, "/")}`;
  const bundleAbs = `/data/${bundleRel.replace(/\\/g, "/")}`;
  const mergedRel = path.posix.join("models", "voices", voiceId, "merged");
  const mergedAbs = `/data/${mergedRel}`;

  const fileArgs = [
    "-f",
    "compose.yml",
    "-f",
    "compose.dev.yml",
    "-f",
    "compose.train.yml",
  ];
  const envOverrides =
    service === "train"
      ? [
          "-e",
          `TRAIN_JSONL=${bundleAbs}`,
          "-e",
          `OUTPUT_DIR=${adapterAbs}`,
        ]
      : [
          "-e",
          `LORA_ADAPTER_DIR=${adapterAbs}`,
          "-e",
          `MERGED_OUTPUT_DIR=${mergedAbs}`,
        ];

  const workerImage =
    service === "train" ? "big-brain-train:latest" : "big-brain-train-merge:latest";
  const runningWorkers = runningContainersForImage(workerImage);

  if (runningWorkers.length > 0) {
    const names = runningWorkers.join(", ");
    const busyMsg =
      service === "train"
        ? `A training container is already running (${names}). Wait for it to finish or stop it in Docker Desktop, then try again.`
        : `A merge container is already running (${names}). Wait for it to finish or stop it in Docker Desktop, then try again.`;
    onProgress?.({ phase: "log", message: busyMsg });
    return Promise.resolve({ ok: false, cancelled: false, stdout: "", stderr: busyMsg });
  }

  onProgress?.({
    phase: "start",
    message:
      service === "train"
        ? "Starting LoRA training in Docker (GPU)…"
        : "Starting merge step in Docker…",
  });

  return new Promise((resolve) => {
    const stdout: string[] = [];
    const stderr: string[] = [];
    onProgress?.({
      phase: "docker",
      message: "Docker Compose is launching the training worker…",
    });
    const child = spawn(
      "docker",
      [
        "compose",
        ...fileArgs,
        "--profile",
        "train",
        "run",
        "-T",
        "--rm",
        "--remove-orphans",
        ...envOverrides,
        service,
      ],
      {
        cwd: composeDir(),
        env: {
          ...process.env,
          HOST_DATA_DIR: composeHostDataDir(env),
          DATA_DIR: dataDir,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    const job: ActiveVoiceDockerJob = {
      voiceId,
      service,
      child,
      logFollower: null,
      container: null,
      cancelled: false,
    };
    activeVoiceDockerJob = job;
    const outTail: string[] = [];
    const errTail: string[] = [];
    const logTail: string[] = [];
    let logFollower: ChildProcess | null = null;
    let followedContainer: string | null = null;

    const maybeFollowContainer = (line: string) => {
      const m = line.match(COMPOSE_CONTAINER_CREATED);
      if (!m?.groups?.name) return;
      const name = m.groups.name;
      if (followedContainer === name) return;
      followedContainer = name;
      job.container = name;
      logFollower?.kill("SIGTERM");
      onProgress?.({
        phase: "setup",
        message: "Training container started — streaming GPU worker logs…",
      });
      logFollower = startDockerLogFollow(name, service, onProgress, logTail);
      job.logFollower = logFollower;
      logFollower.on("close", () => {
        if (logFollower && followedContainer === name) {
          logFollower = null;
          job.logFollower = null;
        }
      });
    };

    const onOut = pipeTrainLogs(service, onProgress, outTail, maybeFollowContainer);
    const onErr = pipeTrainLogs(service, onProgress, errTail, maybeFollowContainer);
    child.stdout?.on("data", (c) => {
      stdout.push(c.toString());
      onOut(c);
    });
    child.stderr?.on("data", (c) => {
      stderr.push(c.toString());
      onErr(c);
    });
    child.on("close", (code) => {
      logFollower?.kill("SIGTERM");
      logFollower = null;
      const cancelled = job.cancelled;
      const composeLog = `${stdout.join("")}${stderr.join("")}${logTail.join("\n")}`;
      const fullLog = appendContainerLogsIfPresent(composeLog, followedContainer);
      removeTrainContainer(followedContainer);
      followedContainer = null;
      if (activeVoiceDockerJob === job) {
        activeVoiceDockerJob = null;
      }
      persistVoiceJobLog(
        env,
        voiceId,
        service === "train" ? "train" : "install",
        fullLog,
      );

      let ok = code === 0 && !cancelled;
      if (ok && logLooksLikePythonFailure(fullLog)) {
        ok = false;
      }
      if (ok && service === "train-merge") {
        const mergedHost = path.join(env.DATA_DIR, "models", "voices", voiceId, "merged");
        if (!dirHasMergedModel(mergedHost)) {
          ok = false;
          onProgress?.({
            phase: "log",
            message:
              "Merge exited OK but merged weights were not found on disk. See install-last.log under this voice in data/.",
          });
        }
      }

      if (cancelled) {
        onProgress?.({ phase: "cancelled", message: "Stopping training…" });
      } else if (ok) {
        onProgress?.({
          phase: "finishing",
          message:
            service === "train"
              ? "Training finished — saving adapter…"
              : "Merge finished — voice weights saved.",
        });
        if (service === "train-merge") {
          onProgress?.({
            phase: "log",
            message: `Merge log saved to data/training/voices/${voiceId}/logs/install-last.log (Docker removes the container when done).`,
          });
        }
      } else {
        const last = fullLog
          .split("\n")
          .map((l) => l.trim())
          .filter(
            (l) =>
              l.length > 10 &&
              !l.startsWith("Container ") &&
              !l.startsWith("time="),
          )
          .slice(-3)
          .join(" ");
        onProgress?.({
          phase: "log",
          message: last
            ? `Training stopped — ${last.slice(0, 160)}`
            : "Training container exited with an error.",
        });
      }
      resolve({
        ok,
        cancelled,
        stdout: fullLog,
        stderr: cancelled ? "CANCELLED_BY_USER" : ok ? "" : fullLog,
      });
    });
    child.on("error", (err) => {
      if (activeVoiceDockerJob === job) {
        activeVoiceDockerJob = null;
      }
      onProgress?.({ phase: "log", message: err.message });
      resolve({ ok: false, cancelled: false, stdout: "", stderr: err.message });
    });
  });
}