#!/usr/bin/env node
/**
 * Merge LoRA adapter → full model (CPU/GPU in train image; needs adapter on disk).
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const composeDir = path.join(root, "runtime", "compose");

const args = [
  "compose",
  "-f",
  "compose.yml",
  "-f",
  "compose.dev.yml",
  "-f",
  "compose.train.yml",
  "--profile",
  "train",
  "run",
  "--rm",
  "train-merge",
];

const child = spawn("docker", args, {
  cwd: composeDir,
  stdio: "inherit",
  env: process.env,
});

child.on("exit", (code) => process.exit(code ?? 1));