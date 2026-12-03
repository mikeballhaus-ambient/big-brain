#!/usr/bin/env node
/**
 * Copy sibling /workspaces/ecan (or ECAN_ROOT) package sources into vendor/ecan
 * so Docker builds (context = big-brain root) can install @ecan-framework/* without npm publish.
 *
 *   npm run ecan:vendor
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ecanRoot = process.env.ECAN_ROOT
  ? path.resolve(process.env.ECAN_ROOT)
  : path.resolve(root, "..", "ecan");
const vendorRoot = path.join(root, "vendor", "ecan");

if (!fs.existsSync(path.join(ecanRoot, "packages", "ecan-core"))) {
  console.error(
    `[ecan:vendor] ECAN repo not found at ${ecanRoot}\n` +
      `  Clone/create sibling folder ../ecan or set ECAN_ROOT.`,
  );
  process.exit(1);
}

const build = spawnSync("npm", ["run", "build"], {
  cwd: ecanRoot,
  stdio: "inherit",
  shell: true,
});
if (build.status !== 0) process.exit(build.status ?? 1);

fs.rmSync(vendorRoot, { recursive: true, force: true });
fs.mkdirSync(vendorRoot, { recursive: true });

for (const name of ["ecan-core", "ecan-node"]) {
  const src = path.join(ecanRoot, "packages", name);
  const dest = path.join(vendorRoot, name);
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of ["package.json", "LICENSE", "NOTICE", "README.md", "dist"]) {
    const from = path.join(src, entry);
    if (!fs.existsSync(from)) continue;
    const to = path.join(dest, entry);
    fs.cpSync(from, to, { recursive: true });
  }
  console.log(`[ecan:vendor] synced ${name} → vendor/ecan/${name}`);
}

console.log(`[ecan:vendor] done (from ${ecanRoot})`);
