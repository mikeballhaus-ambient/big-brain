import type { CreateMcpServerRequest } from "./schemas.js";

export type McpImportEntry = {
  key: string;
  request: CreateMcpServerRequest;
};

export type McpImportParseResult = {
  entries: McpImportEntry[];
  errors: string[];
};

function asServerMap(parsed: unknown): Record<string, unknown> | null {
  if (!parsed || typeof parsed !== "object") return null;
  const root = parsed as Record<string, unknown>;
  if (root.mcpServers && typeof root.mcpServers === "object") {
    return root.mcpServers as Record<string, unknown>;
  }
  return root;
}

function entryFromValue(
  key: string,
  raw: unknown,
): { request: CreateMcpServerRequest } | { error: string } {
  if (!raw || typeof raw !== "object") {
    return { error: "expected an object" };
  }
  const v = raw as Record<string, unknown>;
  const name = key.trim().slice(0, 100) || "Imported MCP";
  if (typeof v.url === "string" && v.url.trim()) {
    return {
      request: {
        name,
        enabled: true,
        transport: "http",
        url: v.url.trim(),
      },
    };
  }
  if (typeof v.command === "string" && v.command.trim()) {
    const args = Array.isArray(v.args)
      ? v.args.filter((a): a is string => typeof a === "string").slice(0, 32)
      : undefined;
    const env =
      v.env && typeof v.env === "object"
        ? Object.fromEntries(
            Object.entries(v.env as Record<string, unknown>).filter(
              (e): e is [string, string] => typeof e[1] === "string",
            ),
          )
        : undefined;
    return {
      request: {
        name,
        enabled: true,
        transport: "stdio",
        command: v.command.trim(),
        args,
        env,
      },
    };
  }
  return { error: "need command or url" };
}

/** Parse Cursor-style `mcp.json` or `{ "mcpServers": { ... } }` fragment. */
export function parseCursorMcpServersJson(raw: string): McpImportParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { entries: [], errors: ["Invalid JSON"] };
  }

  const map = asServerMap(parsed);
  if (!map) {
    return { entries: [], errors: ["Expected mcpServers object or a flat server map"] };
  }

  const entries: McpImportEntry[] = [];
  const errors: string[] = [];
  for (const [key, value] of Object.entries(map)) {
    const result = entryFromValue(key, value);
    if ("error" in result) {
      errors.push(`${key}: ${result.error}`);
      continue;
    }
    entries.push({ key, request: result.request });
  }
  return { entries, errors };
}