import type { Tool as McpTool } from "@modelcontextprotocol/sdk/types.js";
import type { McpServerConfig } from "@big-brain/shared";
import type { ConnectedMcpServer } from "./mcp-chat-session.js";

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
    const listed = await entry.client.listTools();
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
          description: tool.description ?? `Tool ${tool.name} on ${entry.config.name}`,
          parameters: mcpInputSchema(tool),
        },
      });
    }
  }

  return { tools, routes };
}