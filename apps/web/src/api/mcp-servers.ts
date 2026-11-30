import type {
  CreateMcpServerRequest,
  McpImportResult,
  McpServerConfig,
  McpServerTestResult,
  PatchMcpServerRequest,
} from "@big-brain/shared";

export async function ensureDefaultMcpServers(): Promise<{ added: string[] }> {
  const res = await fetch("/api/v1/mcp/servers/ensure-defaults", {
    method: "POST",
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `ensure mcp defaults ${res.status}`);
  }
  return res.json() as Promise<{ added: string[] }>;
}

export async function fetchMcpServers(): Promise<McpServerConfig[]> {
  const res = await fetch("/api/v1/mcp/servers");
  if (!res.ok) throw new Error(`mcp servers ${res.status}`);
  const body = (await res.json()) as { servers: McpServerConfig[] };
  return body.servers;
}

export async function createMcpServer(
  input: CreateMcpServerRequest,
): Promise<McpServerConfig> {
  const res = await fetch("/api/v1/mcp/servers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `create mcp server ${res.status}`);
  }
  return res.json() as Promise<McpServerConfig>;
}

export async function patchMcpServer(
  id: string,
  input: PatchMcpServerRequest,
): Promise<McpServerConfig> {
  const res = await fetch(`/api/v1/mcp/servers/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `patch mcp server ${res.status}`);
  }
  return res.json() as Promise<McpServerConfig>;
}

export async function deleteMcpServer(id: string): Promise<void> {
  const res = await fetch(`/api/v1/mcp/servers/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `delete mcp server ${res.status}`);
  }
}

export async function importMcpServers(json: string): Promise<McpImportResult> {
  const res = await fetch("/api/v1/mcp/servers/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `import mcp servers ${res.status}`);
  }
  return res.json() as Promise<McpImportResult>;
}

export async function testMcpServer(id: string): Promise<McpServerTestResult> {
  const res = await fetch(`/api/v1/mcp/servers/${encodeURIComponent(id)}/test`, {
    method: "POST",
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `test mcp server ${res.status}`);
  }
  return res.json() as Promise<McpServerTestResult>;
}