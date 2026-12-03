import type { McpServerConfig } from "@big-brain/shared";
import type { Env } from "../env.js";
import { connectMcpClient, type ConnectedMcpServer } from "./connect-client.js";
import { isMcpConnectionClosedError } from "./mcp-connection-errors.js";
import { mcpLog, mcpLogFailure } from "./mcp-debug-log.js";
import { materializeMcpServerConfigForRuntime } from "./materialize-mcp-config.js";

const MCP_POOL_PING_MS = 8_000;

async function pingMcpClient(connected: ConnectedMcpServer): Promise<void> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      connected.client.listTools(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("MCP pool ping timed out")),
          MCP_POOL_PING_MS,
        );
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

type PoolEntry = {
  configKey: string;
  connected: ConnectedMcpServer;
  lastUsedAt: number;
};

function connectionConfigKey(config: McpServerConfig): string {
  return JSON.stringify({
    id: config.id,
    transport: config.transport,
    command: config.command,
    args: config.args,
    cwd: config.cwd,
    env: config.env,
    url: config.url,
    headers: config.headers,
    updatedAt: config.updatedAt,
  });
}

class McpRuntimePool {
  private readonly entries = new Map<string, PoolEntry>();
  private readonly inFlight = new Map<string, Promise<ConnectedMcpServer>>();

  /** Live client for this server id, or connect and cache. */
  async acquire(
    config: McpServerConfig,
    env: Env,
  ): Promise<ConnectedMcpServer> {
    config = materializeMcpServerConfigForRuntime(config, env);
    const key = connectionConfigKey(config);
    const existing = this.entries.get(config.id);
    if (existing && existing.configKey === key) {
      try {
        await pingMcpClient(existing.connected);
        existing.lastUsedAt = Date.now();
        return { ...existing.connected, config };
      } catch (err) {
        if (!isMcpConnectionClosedError(err)) {
          mcpLogFailure("MCP pool ping failed", config, err);
          throw err;
        }
        mcpLog("warn", "MCP pool evicting stale connection", {
          serverId: config.id,
          serverName: config.name,
          reason: err instanceof Error ? err.message : String(err),
        });
        await this.evict(config.id);
      }
    }

    if (existing) {
      await this.evict(config.id);
    }

    const pending = this.inFlight.get(config.id);
    if (pending) {
      const connected = await pending;
      return { ...connected, config };
    }

    const connectPromise = connectMcpClient(config, env)
      .then((connected) => {
        this.entries.set(config.id, {
          configKey: key,
          connected,
          lastUsedAt: Date.now(),
        });
        this.inFlight.delete(config.id);
        return connected;
      })
      .catch((err) => {
        this.inFlight.delete(config.id);
        throw err;
      });

    this.inFlight.set(config.id, connectPromise);
    const connected = await connectPromise;
    return { ...connected, config };
  }

  async acquireMany(
    configs: McpServerConfig[],
    env: Env,
  ): Promise<ConnectedMcpServer[]> {
    return Promise.all(configs.map((c) => this.acquire(c, env)));
  }

  async evict(serverId: string): Promise<void> {
    this.inFlight.delete(serverId);
    const entry = this.entries.get(serverId);
    if (!entry) return;
    this.entries.delete(serverId);
    try {
      await entry.connected.client.close();
    } catch {
      /* ignore */
    }
  }

  async shutdown(): Promise<void> {
    const ids = [...this.entries.keys()];
    await Promise.all(ids.map((id) => this.evict(id)));
    this.inFlight.clear();
  }
}

export const mcpRuntimePool = new McpRuntimePool();