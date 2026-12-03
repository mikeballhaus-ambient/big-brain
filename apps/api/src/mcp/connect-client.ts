import type { McpServerConfig } from "@big-brain/shared";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Env } from "../env.js";
import { MCP_CHAT_CONNECT_TIMEOUT_MS } from "./constants.js";
import { headersToRecord } from "./mcp-headers.js";
import { validateMcpHttpUrl } from "./validate-mcp-url.js";
import { mcpLog, mcpLogFailure, mcpLogVerbose, mcpServerSummary } from "./mcp-debug-log.js";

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
    const apiBase = `http://127.0.0.1:${env.PORT}`;
    const childEnv: Record<string, string> = {
      ...Object.fromEntries(
        Object.entries(process.env).filter(
          (entry): entry is [string, string] => entry[1] !== undefined,
        ),
      ),
      ...(config.env ?? {}),
      BB_API_URL: config.env?.BB_API_URL?.trim() || apiBase,
    };
    const transport = new StdioClientTransport({
      command,
      args: config.args ?? [],
      env: childEnv,
      cwd: config.cwd,
      stderr: "pipe",
    });
    transport.stderr?.on("data", (chunk: Buffer | string) => {
      const text = (typeof chunk === "string" ? chunk : chunk.toString())
        .trim()
        .slice(0, 4000);
      if (!text) return;
      mcpLog(
        mcpLogVerbose(env) ? "debug" : "warn",
        "MCP server stderr",
        { ...mcpServerSummary(config), stderr: text },
        env,
      );
    });
    try {
      await connectWithTimeout(client, transport);
    } catch (err) {
      mcpLogFailure("MCP stdio connect failed", config, err, {
        bbApiUrl: childEnv.BB_API_URL,
      });
      throw err;
    }
    mcpLog("debug", "MCP stdio connected", mcpServerSummary(config), env);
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
    try {
      await connectWithTimeout(client, transport);
    } catch (err) {
      mcpLogFailure("MCP HTTP connect failed", config, err, { url: urlRaw });
      throw err;
    }
    mcpLog("debug", "MCP HTTP connected", mcpServerSummary(config), env);
    return { config, client };
  }

  throw new Error(`Unsupported MCP transport: ${config.transport}`);
}