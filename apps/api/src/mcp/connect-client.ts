import type { McpServerConfig } from "@big-brain/shared";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Env } from "../env.js";
import { MCP_CHAT_CONNECT_TIMEOUT_MS } from "./constants.js";
import { headersToRecord } from "./mcp-headers.js";
import { validateMcpHttpUrl } from "./validate-mcp-url.js";

export type ConnectedMcpServer = {
  config: McpServerConfig;
  client: Client;
};

function assertSafeCommand(command: string): void {
  if (/[;&|`$]/.test(command)) {
    throw new Error("MCP command must not contain shell metacharacters");
  }
}

async function connectWithTimeout(client: Client, transport: unknown): Promise<void> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const connectDone = client.connect(transport as never);
    await Promise.race([
      connectDone,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () =>
            reject(
              new Error(`MCP connect timed out after ${MCP_CHAT_CONNECT_TIMEOUT_MS}ms`),
            ),
          MCP_CHAT_CONNECT_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export async function connectMcpClient(
  config: McpServerConfig,
  env: Env,
): Promise<ConnectedMcpServer> {
  const client = new Client(
    { name: "big-brain-api", version: "0.1.0" },
    { capabilities: {} },
  );

  if (config.transport === "stdio") {
    const command = config.command?.trim();
    if (!command) throw new Error(`MCP server "${config.name}" has no command`);
    assertSafeCommand(command);
    const transport = new StdioClientTransport({
      command,
      args: config.args ?? [],
      env: config.env,
      cwd: config.cwd,
      stderr: "pipe",
    });
    transport.stderr?.on("data", () => {
      /* keep MCP server stderr off the API console */
    });
    await connectWithTimeout(client, transport);
    return { config, client };
  }

  if (config.transport === "http") {
    const urlRaw = config.url?.trim();
    if (!urlRaw) throw new Error(`MCP server "${config.name}" has no url`);
    const url = await validateMcpHttpUrl(urlRaw, env);
    const headerRecord = headersToRecord(config.headers);
    const transport = new StreamableHTTPClientTransport(url, {
      redirectPolicy: "same-origin",
      requestInit: {
        headers: headerRecord,
      },
    });
    await connectWithTimeout(client, transport);
    return { config, client };
  }

  throw new Error(`Unsupported MCP transport: ${config.transport}`);
}