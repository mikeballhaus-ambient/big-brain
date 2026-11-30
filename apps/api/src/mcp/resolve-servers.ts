import type { McpServerConfig } from "@big-brain/shared";
import type { Env } from "../env.js";
import { listMcpServers } from "./mcp-store.js";

export function resolveMcpServersForChat(
  env: Env,
  mcpServerIds: string[] | undefined,
  useTools: boolean | undefined,
): { servers: McpServerConfig[]; toolsActive: boolean } {
  const all = listMcpServers(env).filter((s) => s.enabled);

  if (useTools === false) {
    return { servers: [], toolsActive: false };
  }

  const explicitIds = mcpServerIds?.filter(Boolean) ?? [];
  const toolsRequested = useTools === true || explicitIds.length > 0;

  if (!toolsRequested) {
    return { servers: [], toolsActive: false };
  }

  const servers =
    explicitIds.length > 0
      ? all.filter((s) => new Set(explicitIds).has(s.id))
      : all;

  return { servers, toolsActive: servers.length > 0 };
}