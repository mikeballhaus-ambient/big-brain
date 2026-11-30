import type { FastifyBaseLogger } from "fastify";
import type { Env } from "../env.js";
import { getCompanion } from "../companion-store.js";
import { mcpRuntimePool } from "../mcp/mcp-runtime-pool.js";
import { listMcpServers } from "../mcp/mcp-store.js";

/** Pre-connect default MCP servers (companion profile) so first chat skips cold spawn. */
export function scheduleMcpWarmupOnBoot(env: Env, log: FastifyBaseLogger): void {
  const companion = getCompanion(env);
  const enabled = new Set(companion.defaultMcpServerIds);
  const servers = listMcpServers(env).filter(
    (s) => s.enabled && enabled.has(s.id),
  );
  if (servers.length === 0) return;

  void (async () => {
    try {
      await mcpRuntimePool.acquireMany(servers, env);
      log.info(
        { count: servers.length, names: servers.map((s) => s.name) },
        "[big-brain] MCP runtime pool warmed",
      );
    } catch (err) {
      log.warn(
        { err },
        "[big-brain] MCP warmup skipped (first chat will connect)",
      );
    }
  })();
}