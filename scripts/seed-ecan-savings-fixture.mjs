#!/usr/bin/env node
/**
 * Write a fat text blob under DATA_DIR for the §1.6 max-savings walkthrough.
 * Filesystem MCP is seeded read-only on DATA_DIR — not repo fixtures/.
 *
 *   node scripts/seed-ecan-savings-fixture.mjs
 *
 * Target ~24 KiB so a single read hits the host tool-result cap (~12k) and
 * still leaves a large inline baseline vs a tiny opaque pointer.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = process.env.DATA_DIR || path.join(root, "data");
const outDir = path.join(dataDir, "ecan-savings");
const outFile = path.join(outDir, "max-savings-blob.txt");

fs.mkdirSync(outDir, { recursive: true });

const header = [
  "ECAN max-savings fixture",
  "Purpose: inflate MCP tool results so hybrid offload pointers beat inline baselines.",
  "Each line is unique; models must call the filesystem read tool — do not invent lines.",
  "",
].join("\n");

const lines = [header];
let n = 0;
while (Buffer.byteLength(lines.join("\n"), "utf8") < 24_576) {
  n += 1;
  lines.push(
    `L${String(n).padStart(5, "0")} marker=${(n * 7919) % 9973} payload=${"xy".repeat(40)} note=savings-demo-line-${n}`,
  );
}
fs.writeFileSync(outFile, `${lines.join("\n")}\n`, "utf8");
const bytes = fs.statSync(outFile).size;
console.log(
  `Wrote ${outFile} (${bytes} bytes, ${n} lines). Filesystem MCP path: ecan-savings/max-savings-blob.txt`,
);
