import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** `big-brain/` repo root from `apps/api/src/lib`. */
export function repoRoot(): string {
  return path.resolve(here, "../../../..");
}

export function composeDir(): string {
  return path.join(repoRoot(), "runtime", "compose");
}