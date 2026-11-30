#!/usr/bin/env node
/**
 * Start chroma + llm-chat + llm-embed for `npm run dev`, applying voice-lora/merged overlays on chat only.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import {
  composeDir,
  devLlmComposePlan,
  repoRoot,
} from "./lib/dev-llm-compose-env.mjs";

const dataDir = process.env.DATA_DIR?.trim() || path.join(repoRoot, "data");
const { files, childEnv, mode } = devLlmComposePlan(dataDir);
const fileArgs = files.flatMap((f) => ["-f", f]);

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
  console.log(`[dev:infra] llm-chat started with personality overlay (${mode})`);
}