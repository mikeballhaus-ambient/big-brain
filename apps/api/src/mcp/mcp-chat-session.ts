import type { McpServerConfig } from "@big-brain/shared";
import type { Env } from "../env.js";
import type { ConnectedMcpServer } from "./connect-client.js";
import { mcpRuntimePool } from "./mcp-runtime-pool.js";

export type { ConnectedMcpServer };

/** Borrow pooled MCP clients for this chat turn (not torn down after the turn). */
export async function connectMcpServersForChat(
  configs: McpServerConfig[],
  env: Env,
): Promise<ConnectedMcpServer[]> {
  return mcpRuntimePool.acquireMany(configs, env);
}