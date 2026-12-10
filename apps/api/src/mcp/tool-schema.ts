import type { Tool as McpTool } from "@modelcontextprotocol/sdk/types.js";
import type { McpServerConfig } from "@big-brain/shared";
import type { ConnectedMcpServer } from "./mcp-chat-session.js";
import { MCP_TOOL_DESCRIPTION_MAX_CHARS } from "./constants.js";
import { McpServerToolError } from "./mcp-connection-errors.js";
import { mcpLogFailure } from "./mcp-debug-log.js";
import { registerMcpToolsWithBbEcan } from "../ecan/bb-ecan-runtime.js";

export type OpenAiToolDefinition = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
};

export type ToolRoute = {
  serverId: string;
  serverName: string;
  toolName: string;
  openAiName: string;
};

function slugServerName(config: McpServerConfig): string {
  const fromName = config.name
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return fromName || config.id.slice(0, 8);
}

export function openAiToolName(config: McpServerConfig, toolName: string): string {
  return `${slugServerName(config)}__${toolName}`;
}

/** Prefer `slug__tool`; on collision add server id so multi-server merge stays unique. */
export function uniqueOpenAiToolName(
  config: McpServerConfig,
  toolName: string,
  taken: Set<string>,
): string {
  const primary = openAiToolName(config, toolName);
  if (!taken.has(primary)) return primary;
  const withId = `${slugServerName(config)}__${config.id.slice(0, 8)}__${toolName}`;
  if (!taken.has(withId)) return withId;
  let n = 2;
  let candidate = `${withId}_${n}`;
  while (taken.has(candidate)) {
    n += 1;
    candidate = `${withId}_${n}`;
  }
  return candidate;
}

export function parseOpenAiToolName(
  openAiName: string,
  routes: Map<string, ToolRoute>,
): ToolRoute | undefined {
  return routes.get(openAiName);
}

function trimToolDescription(desc: string | undefined, fallback: string): string {
  const raw = (desc?.trim() || fallback).replace(/\s+/g, " ");
  if (raw.length <= MCP_TOOL_DESCRIPTION_MAX_CHARS) return raw;
  return `${raw.slice(0, MCP_TOOL_DESCRIPTION_MAX_CHARS - 1)}…`;
}

function mcpInputSchema(tool: McpTool): Record<string, unknown> {
  const schema = tool.inputSchema;
  if (schema && typeof schema === "object") {
    return schema as Record<string, unknown>;
  }
  return { type: "object", properties: {} };
}

export async function buildOpenAiToolsFromServers(
  connected: ConnectedMcpServer[],
): Promise<{ tools: OpenAiToolDefinition[]; routes: Map<string, ToolRoute> }> {
  const tools: OpenAiToolDefinition[] = [];
  const routes = new Map<string, ToolRoute>();

  for (const entry of connected) {
    let listed;
    try {
      listed = await entry.client.listTools();
    } catch (err) {
      mcpLogFailure("MCP listTools failed", entry.config, err);
      throw new McpServerToolError(
        err instanceof Error ? err.message : "listTools failed",
        entry.config,
      );
    }
    const taken = new Set(routes.keys());
    for (const tool of listed.tools ?? []) {
      const openAiName = uniqueOpenAiToolName(entry.config, tool.name, taken);
      taken.add(openAiName);

      routes.set(openAiName, {
        serverId: entry.config.id,
        serverName: entry.config.name,
        toolName: tool.name,
        openAiName,
      });

      tools.push({
        type: "function",
        function: {
          name: openAiName,
          description: trimToolDescription(
            tool.description,
            `Tool ${tool.name} on ${entry.config.name}`,
          ),
          parameters: mcpInputSchema(tool),
        },
      });
    }
  }

  // Expand digests then register every MCP tool name with ECAN ToolRegistry.
  registerMcpToolsWithBbEcan([...routes.values()].map((r) => r.toolName));

  return { tools, routes };
}

/** Keep only tools whose route server id is in the CompetenceProgram allowlist. */
export function filterOpenAiToolsByMcpServerIds(
  tools: OpenAiToolDefinition[],
  routes: Map<string, ToolRoute>,
  allowedServerIds: string[],
): { tools: OpenAiToolDefinition[]; routes: Map<string, ToolRoute> } {
  if (allowedServerIds.length === 0) {
    return { tools: [], routes: new Map() };
  }
  const allow = new Set(allowedServerIds);
  const nextRoutes = new Map<string, ToolRoute>();
  const nextTools: OpenAiToolDefinition[] = [];
  for (const tool of tools) {
    const route = routes.get(tool.function.name);
    if (!route || !allow.has(route.serverId)) continue;
    nextTools.push(tool);
    nextRoutes.set(tool.function.name, route);
  }
  return { tools: nextTools, routes: nextRoutes };
}

/** Char estimate for OpenAI `tools` array (schemas dominate shared prefill floor). */
export function estimateOpenAiToolsChars(tools: OpenAiToolDefinition[]): number {
  if (tools.length === 0) return 0;
  return JSON.stringify(tools).length;
}