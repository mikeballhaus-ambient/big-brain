#!/usr/bin/env node
/**
 * Start chroma + llm-chat + llm-embed for `npm run dev`, applying voice-lora/merged overlays on chat only.
 * Skips `compose up` when all three are already running and llm-chat matches voice-config (no pull / recreate).
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  composeDir,
  devInfraContainersRunning,
  devLlmComposePlan,
  loadVoiceConfig,
  repoRoot,
  runningLlmMatchesVoicePlan,
} from "./lib/dev-llm-compose-env.mjs";

const dataDir = process.env.DATA_DIR?.trim() || path.join(repoRoot, "data");
const { files, childEnv, mode } = devLlmComposePlan(dataDir);
const fileArgs = files.flatMap((f) => ["-f", f]);
const force = process.env.BB_DEV_INFRA_FORCE === "1";

if (!force && devInfraContainersRunning()) {
  const overlayOk = runningLlmMatchesVoicePlan(dataDir);
  console.log(
    "[dev:infra] Chroma, llm-embed, and llm-chat already running — skipping compose up",
  );
  if (!overlayOk) {
    const voice = loadVoiceConfig(dataDir);
    console.warn(
      `[dev:infra] llm-chat argv may not match voice config (SQLite mode=${voice.mode}). To realign: npm run dev:infra:down then npm run dev, or restart LLM from Settings → Runtime`,
    );
  }
  console.log(
    "[dev:infra] Force compose up: BB_DEV_INFRA_FORCE=1 npm run dev:infra",
  );
  process.exit(0);
}

const r = spawnSync(
  "docker",
  [
    "compose",
    ...fileArgs,
    "--profile",
    "app",
    "up",
    "-d",
    "chroma",
    "llm-embed",
    "llm-chat",
  ],
  { cwd: composeDir, env: childEnv, stdio: "inherit" },
);

if (r.status !== 0) {
  process.exit(r.status ?? 1);
}

if (mode === "adapter" || mode === "merged") {
  console.log(`[dev:infra] llm-chat up with personality overlay (${mode})`);
} else {
  console.log("[dev:infra] llm-chat up (base model)");
}