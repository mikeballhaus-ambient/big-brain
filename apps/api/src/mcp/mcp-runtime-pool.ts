import type { McpServerConfig } from "@big-brain/shared";
import type { Env } from "../env.js";
import { connectMcpClient, type ConnectedMcpServer } from "./connect-client.js";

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
    const key = connectionConfigKey(config);
    const existing = this.entries.get(config.id);
    if (existing && existing.configKey === key) {
      existing.lastUsedAt = Date.now();
      return { ...existing.connected, config };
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