#!/usr/bin/env node
import { spawn } from "node:child_process";
import { waitForDevApi } from "./wait-dev-api.mjs";

function run(cmd, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: "inherit",
      env,
      shell: false,
    });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

await waitForDevApi();
await run("npm", ["run", "dev", "-w", "@big-brain/web"]);