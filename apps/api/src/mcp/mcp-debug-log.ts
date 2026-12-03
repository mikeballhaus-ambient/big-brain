import type { FastifyBaseLogger } from "fastify";
import type { McpServerConfig } from "@big-brain/shared";
import type { Env } from "../env.js";

let logger: FastifyBaseLogger | null = null;

/** Call once at API boot so MCP events use Fastify/pino (dev console). */
export function attachMcpRuntimeLogger(log: FastifyBaseLogger): void {
  logger = log;
}

export function mcpLogVerbose(_env?: Env): boolean {
  const v = process.env.BB_MCP_DEBUG;
  return v === "1" || v === "true";
}

export function mcpServerSummary(config: McpServerConfig): Record<string, unknown> {
  return {
    serverId: config.id,
    serverName: config.name,
    transport: config.transport,
    command: config.command,
    args: config.args?.slice(0, 8),
    cwd: config.cwd,
  };
}

type McpLogLevel = "debug" | "info" | "warn" | "error";

function writeLog(
  level: McpLogLevel,
  msg: string,
  fields?: Record<string, unknown>,
): void {
  const payload = fields ?? {};
  if (logger) {
    logger[level](payload, msg);
    return;
  }
  const line = `[mcp] ${msg}`;
  if (level === "error") console.error(line, payload);
  else if (level === "warn") console.warn(line, payload);
  else console.log(line, payload);
}

export function mcpLog(
  level: McpLogLevel,
  msg: string,
  fields?: Record<string, unknown>,
  env?: Env,
): void {
  if (level === "debug" && !mcpLogVerbose(env)) return;
  writeLog(level, msg, fields);
}

/** Connection / listTools / callTool failures — always logged. */
export function mcpLogFailure(
  msg: string,
  config: McpServerConfig,
  err: unknown,
  extra?: Record<string, unknown>,
): void {
  const errMsg = err instanceof Error ? err.message : String(err);
  const fields: Record<string, unknown> = {
    ...mcpServerSummary(config),
    error: errMsg,
    ...extra,
  };
  const args = config.args ?? [];
  if (args.some((a) => a.includes("${REPO_ROOT}"))) {
    fields.unresolvedArgs = true;
    fields.hint =
      "MCP args still contain ${REPO_ROOT} — run ensureDefaultMcpServers repair or restart API after upgrade";
  }
  writeLog("warn", msg, fields);
}