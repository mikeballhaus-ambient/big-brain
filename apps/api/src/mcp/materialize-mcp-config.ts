import {
  resolveMcpServerSeedPaths,
  type McpServerConfig,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { repoRoot } from "../lib/repo-root.js";

const UNRESOLVED_PLACEHOLDER = /\$\{(REPO_ROOT|DATA_DIR|APP_DB)\}/;

export function mcpConfigHasUnresolvedPaths(config: McpServerConfig): boolean {
  return (config.args ?? []).some((a) => UNRESOLVED_PLACEHOLDER.test(a));
}

/** Resolve `${REPO_ROOT}`, `${DATA_DIR}`, `${APP_DB}` in stdio args before spawn. */
export function materializeMcpServerConfigForRuntime(
  config: McpServerConfig,
  env: Env,
): McpServerConfig {
  if (!mcpConfigHasUnresolvedPaths(config)) return config;
  const args = resolveMcpServerSeedPaths(
    config.args ?? [],
    env.DATA_DIR,
    repoRoot(),
  );
  return { ...config, args };
}