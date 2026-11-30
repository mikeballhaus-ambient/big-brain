#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { dockerDevHost } from "./docker-dev-host.mjs";

const host = dockerDevHost();
const deadline = Date.now() + 900_000;
const targets = [
  { name: "Chroma", url: `http://${host}:8000/api/v1/heartbeat` },
  { name: "llm-embed", url: `http://${host}:8082/v1/models` },
  { name: "llm-chat", url: `http://${host}:8081/v1/models` },
];

const readyLogged = new Set();
let lastLlmHint = 0;
let lastWaitingLog = 0;

function llmContainerState() {
  const r = spawnSync(
    "docker",
    [
      "inspect",
      "big-brain-llm-chat-1",
      "--format",
      "{{.State.Status}} {{.State.ExitCode}}",
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) return null;
  return r.stdout.trim();
}

function maybePrintLlmHint() {
  const now = Date.now();
  if (now - lastLlmHint < 30_000) return;
  lastLlmHint = now;
  const state = llmContainerState();
  if (!state) {
    console.error("[dev] LLM container not found — run: npm run dev:infra");
    return;
  }
  const [status, exitCode] = state.split(" ");
  if (status === "exited" && exitCode !== "0") {
    console.error(
      "[dev] llm-chat container crashed (docker logs big-brain-llm-chat-1).",
      "RTX 50-series needs vLLM v0.9.2+ (sm_120); check compose image tag.",
    );
  }
}

async function isReachable({ name, url }) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!readyLogged.has(name)) {
      readyLogged.add(name);
      console.log(`[dev] ${name} ready (${url})`);
    }
    return true;
  } catch {
    if (name === "llm-chat") maybePrintLlmHint();
    return false;
  }
}

async function waitAll() {
  console.log(`[dev] Waiting for infra at ${host} (set BB_DEV_DOCKER_HOST to override)`);
  while (Date.now() < deadline) {
    const results = await Promise.all(targets.map(isReachable));
    if (results.every(Boolean)) return;

    const now = Date.now();
    if (now - lastWaitingLog >= 60_000) {
      const pending = targets.filter((t) => !readyLogged.has(t.name)).map((t) => t.name);
      if (pending.length) {
        console.log(`[dev] Still waiting for: ${pending.join(", ")}`);
      }
      lastWaitingLog = now;
    }

    await new Promise((r) => setTimeout(r, 1500));
  }
  console.error("[dev] Timed out waiting for Chroma / llm-embed / llm-chat.");
  maybePrintLlmHint();
  console.error("      Run: npm run dev:infra");
  console.error("      Logs: docker logs big-brain-llm-chat-1");
  console.error("            docker logs big-brain-llm-embed-1");
  process.exit(1);
}

await waitAll();