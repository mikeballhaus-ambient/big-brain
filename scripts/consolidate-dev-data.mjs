#!/usr/bin/env node
/**
 * Merge obsolete apps/api/data into repo-root data/, then delete legacy tree.
 * Normally runs automatically on API startup (initDb); use this for a manual one-shot.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const dataDir = process.env.DATA_DIR
  ? path.isAbsolute(process.env.DATA_DIR)
    ? process.env.DATA_DIR
    : path.resolve(root, process.env.DATA_DIR)
  : path.join(root, "data");

const { initDb } = await import("../apps/api/src/db/init.ts");
initDb(dataDir);
console.log(`Canonical data dir: ${dataDir}`);