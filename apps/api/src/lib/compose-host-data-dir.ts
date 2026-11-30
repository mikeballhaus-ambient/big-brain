import path from "node:path";
import type { Env } from "../env.js";
import { composeDir } from "./repo-root.js";

/**
 * Path passed to Compose as `HOST_DATA_DIR` for bind mounts into train/llm overlays.
 *
 * With **docker-outside-of-docker**, the API's `env.DATA_DIR` (often `/workspaces/.../data`)
 * is not always visible to the host Docker engine. Set **`BB_HOST_DATA_DIR`** to the
 * host-side `data` folder (devcontainer: `containerEnv` + `${localWorkspaceFolder}/data`).
 */
/** Docker Desktop often needs `\\wsl.localhost\...` instead of `\\wsl$\...`. */
export function normalizeHostDataDirForDocker(raw: string): string {
  let s = raw.trim();
  if (!s) return s;
  if (/^\\\\wsl[$\\/]/i.test(s) || /^\/\/wsl(\$|\.localhost)\//i.test(s)) {
    s = s.replace(/^\\\\wsl\$/i, "\\\\wsl.localhost");
    s = s.replace(/^\/\/wsl\$\//i, "\\\\wsl.localhost\\");
    s = s.replace(/^\/\/wsl\.localhost\//i, "\\\\wsl.localhost\\");
    s = s.replace(/\//g, "\\");
  }
  return s;
}

export function composeHostDataDir(env: Env): string {
  const override = process.env.BB_HOST_DATA_DIR?.trim();
  if (override) return normalizeHostDataDirForDocker(override);
  // Relative to compose project dir — resolved on the Docker host, not inside the dev container.
  return path.join(composeDir(), "..", "..", "data");
}