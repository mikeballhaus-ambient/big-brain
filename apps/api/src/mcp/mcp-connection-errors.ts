import type { McpServerConfig } from "@big-brain/shared";

/** Thrown when listTools/callTool fails for a specific MCP server (logging + UI). */
export class McpServerToolError extends Error {
  readonly server: McpServerConfig;

  constructor(message: string, server: McpServerConfig) {
    super(message);
    this.name = "McpServerToolError";
    this.server = server;
  }
}

/** MCP JSON-RPC transport died (stdio process exited or stale pooled client). */
export function isMcpConnectionClosedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("Connection closed") ||
    msg.includes("-32000") ||
    /MCP error\s*-?\s*32000/i.test(msg)
  );
}

export function formatMcpConnectionHint(serverName?: string): string {
  const who = serverName ? ` (“${serverName}”)` : "";
  return (
    `MCP server${who} closed its connection` +
    " — the subprocess may have exited. Check the API console for `[mcp]` logs " +
    "(set BB_MCP_DEBUG=1 for verbose). Retry; if it persists, restart `npm run dev` " +
    "or probe that server under Settings → MCP."
  );
}