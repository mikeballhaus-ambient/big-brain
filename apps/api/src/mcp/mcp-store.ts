import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  CreateMcpServerRequestSchema,
  DEFAULT_MCP_FILESYSTEM_SERVER_SEED,
  DEFAULT_MCP_SQLITE_SERVER_SEED,
  DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID,
  DEFAULT_SEEDED_MCP_SQLITE_SERVER_ID,
  materializeMcpServerSeed,
  McpServerConfigSchema,
  PatchMcpServerRequestSchema,
  RECOMMENDED_MCP_SERVER_SEEDS,
  type CreateMcpServerRequest,
  type McpServerConfig,
  type PatchMcpServerRequest,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { mcpRuntimePool } from "./mcp-runtime-pool.js";

type StoreFile = { servers: McpServerConfig[] };

function storePath(dataDir: string): string {
  return path.join(dataDir, "mcp-servers.json");
}

function readStore(dataDir: string): StoreFile {
  const p = storePath(dataDir);
  if (!existsSync(p)) return { servers: [] };
  const raw = JSON.parse(readFileSync(p, "utf8")) as unknown;
  const servers = Array.isArray((raw as StoreFile)?.servers)
    ? (raw as StoreFile).servers
    : [];
  return {
    servers: servers.map((s) => McpServerConfigSchema.parse(s)),
  };
}

function writeStore(dataDir: string, store: StoreFile): void {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(storePath(dataDir), JSON.stringify(store, null, 2), "utf8");
}

export function listMcpServers(env: Env): McpServerConfig[] {
  return readStore(env.DATA_DIR).servers;
}

function isLegacyPythonSqliteMcp(server: McpServerConfig): boolean {
  if (server.command?.trim() === "uvx") return true;
  return (server.args ?? []).some(
    (a) => a === "mcp-server-sqlite" || a.startsWith("mcp-server-sqlite@"),
  );
}

function repairFilesystemMcpPreset(
  store: StoreFile,
  env: Env,
): string | undefined {
  const idx = store.servers.findIndex(
    (s) =>
      s.id === DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID ||
      s.name === DEFAULT_MCP_FILESYSTEM_SERVER_SEED.name,
  );
  if (idx < 0) return undefined;
  const prev = store.servers[idx]!;
  const materialized = materializeMcpServerSeed(
    DEFAULT_MCP_FILESYSTEM_SERVER_SEED,
    env.DATA_DIR,
  );
  if (JSON.stringify(prev.args ?? []) === JSON.stringify(materialized.args)) {
    return undefined;
  }
  store.servers[idx] = McpServerConfigSchema.parse({
    ...prev,
    args: materialized.args,
    updatedAt: new Date().toISOString(),
  });
  return `${prev.name} (args sync)`;
}

function repairSqliteMcpPreset(
  store: StoreFile,
  env: Env,
): string | undefined {
  const idx = store.servers.findIndex(
    (s) =>
      s.id === DEFAULT_SEEDED_MCP_SQLITE_SERVER_ID ||
      s.name === DEFAULT_MCP_SQLITE_SERVER_SEED.name,
  );
  if (idx < 0) return undefined;
  const prev = store.servers[idx]!;
  if (!isLegacyPythonSqliteMcp(prev)) return undefined;
  const materialized = materializeMcpServerSeed(
    DEFAULT_MCP_SQLITE_SERVER_SEED,
    env.DATA_DIR,
  );
  store.servers[idx] = McpServerConfigSchema.parse({
    ...prev,
    command: materialized.command,
    args: materialized.args,
    updatedAt: new Date().toISOString(),
  });
  return `${prev.name} (updated to npx)`;
}

function syncRecommendedMcpEnabled(store: StoreFile): string[] {
  const now = new Date().toISOString();
  const enabled: string[] = [];
  for (const seed of RECOMMENDED_MCP_SERVER_SEEDS) {
    if (!seed.enabled) continue;
    const idx = store.servers.findIndex((s) => s.id === seed.id);
    if (idx < 0) continue;
    const row = store.servers[idx]!;
    if (row.enabled) continue;
    store.servers[idx] = McpServerConfigSchema.parse({
      ...row,
      enabled: true,
      updatedAt: now,
    });
    enabled.push(seed.name);
  }
  return enabled;
}

/** Adds recommended MCP presets when missing (stable ids; paths resolved from DATA_DIR). */
export function ensureDefaultMcpServers(env: Env): string[] {
  const store = readStore(env.DATA_DIR);
  const now = new Date().toISOString();
  const added: string[] = [];

  const fsRepaired = repairFilesystemMcpPreset(store, env);
  if (fsRepaired) added.push(fsRepaired);

  const repaired = repairSqliteMcpPreset(store, env);
  if (repaired) added.push(repaired);

  const reEnabled = syncRecommendedMcpEnabled(store);
  for (const name of reEnabled) {
    added.push(`${name} (enabled)`);
  }

  for (const seed of RECOMMENDED_MCP_SERVER_SEEDS) {
    const exists = store.servers.some(
      (s) =>
        s.id === seed.id ||
        (s.name === seed.name && s.command === seed.command),
    );
    if (exists) continue;

    const materialized = materializeMcpServerSeed(seed, env.DATA_DIR);
    const record = McpServerConfigSchema.parse({
      ...materialized,
      createdAt: now,
      updatedAt: now,
    });
    store.servers.push(record);
    added.push(seed.name);
  }

  if (added.length > 0) {
    writeStore(env.DATA_DIR, store);
    for (const seed of RECOMMENDED_MCP_SERVER_SEEDS) {
      if (added.some((a) => a.startsWith(seed.name))) {
        void mcpRuntimePool.evict(seed.id);
      }
    }
  }
  return added;
}

export function getMcpServerById(
  env: Env,
  id: string,
): McpServerConfig | undefined {
  return listMcpServers(env).find((s) => s.id === id);
}

export function createMcpServer(
  env: Env,
  input: CreateMcpServerRequest,
): McpServerConfig {
  const parsed = CreateMcpServerRequestSchema.parse(input);
  const now = new Date().toISOString();
  const record = McpServerConfigSchema.parse({
    id: randomUUID(),
    name: parsed.name,
    enabled: parsed.enabled ?? true,
    transport: parsed.transport,
    command: parsed.command,
    args: parsed.args,
    cwd: parsed.cwd,
    env: parsed.env,
    url: parsed.url,
    headers: parsed.headers,
    createdAt: now,
    updatedAt: now,
  });
  const store = readStore(env.DATA_DIR);
  store.servers.push(record);
  writeStore(env.DATA_DIR, store);
  return record;
}

export function patchMcpServer(
  env: Env,
  id: string,
  patch: PatchMcpServerRequest,
): McpServerConfig | undefined {
  const parsed = PatchMcpServerRequestSchema.parse(patch);
  const store = readStore(env.DATA_DIR);
  const idx = store.servers.findIndex((s) => s.id === id);
  if (idx < 0) return undefined;
  const prev = store.servers[idx]!;
  const transport = parsed.transport ?? prev.transport;
  const switchedTransport =
    parsed.transport !== undefined && parsed.transport !== prev.transport;
  let command =
    parsed.command !== undefined ? parsed.command : prev.command;
  let url = parsed.url !== undefined ? parsed.url : prev.url;
  let args = parsed.args !== undefined ? parsed.args : prev.args;
  let cwd = parsed.cwd !== undefined ? parsed.cwd : prev.cwd;
  let serverEnv =
    parsed.env !== undefined ? parsed.env : prev.env;
  let headers =
    parsed.headers !== undefined ? parsed.headers : prev.headers;
  if (switchedTransport) {
    if (transport === "http") {
      command = undefined;
      args = undefined;
      cwd = undefined;
      serverEnv = undefined;
    } else {
      url = undefined;
      headers = undefined;
    }
  }
  if (transport === "stdio" && !(command?.trim())) {
    throw new Error("command is required for stdio transport");
  }
  if (transport === "http" && !url) {
    throw new Error("url is required for http transport");
  }
  const next = McpServerConfigSchema.parse({
    ...prev,
    ...parsed,
    transport,
    command,
    args,
    cwd,
    env: serverEnv,
    url,
    headers,
    updatedAt: new Date().toISOString(),
  });
  store.servers[idx] = next;
  writeStore(env.DATA_DIR, store);
  return next;
}

export function deleteMcpServer(env: Env, id: string): boolean {
  const store = readStore(env.DATA_DIR);
  const before = store.servers.length;
  store.servers = store.servers.filter((s) => s.id !== id);
  if (store.servers.length === before) return false;
  writeStore(env.DATA_DIR, store);
  return true;
}