import type { McpServerConfig, McpServerTestResult, McpToolPreview } from "@big-brain/shared";
import type { Env } from "../env.js";
import { mcpRuntimePool } from "./mcp-runtime-pool.js";

export async function probeMcpServer(
  config: McpServerConfig,
  env: Env,
): Promise<McpServerTestResult> {
  const start = Date.now();
  try {
    const connected = await mcpRuntimePool.acquire(config, env);
    const listed = await connected.client.listTools();
    const tools: McpToolPreview[] = (listed.tools ?? []).map((t) => ({
      name: t.name,
      description: t.description,
    }));
    return {
      ok: true,
      connected: true,
      toolCount: tools.length,
      tools,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : "MCP probe failed";
    const error =
      /ENOENT/i.test(raw) && config.command?.trim() === "uvx"
        ? `${raw} — install uv in the dev container: npm run setup:uv (then restart npm run dev)`
        : raw;
    if (/ENOENT|ECONNREFUSED|timed out/i.test(raw)) {
      void mcpRuntimePool.evict(config.id);
    }
    return {
      ok: false,
      connected: false,
      error,
      durationMs: Date.now() - start,
    };
  }
}