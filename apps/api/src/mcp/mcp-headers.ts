import type { McpServerHeader } from "@big-brain/shared";

const FORBIDDEN_HEADER_NAMES = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "upgrade",
  "cookie",
]);

export function headersToRecord(
  headers?: McpServerHeader[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { name, value } of headers ?? []) {
    const n = name.trim();
    if (!n || /[\r\n]/.test(n) || /[\r\n]/.test(value)) {
      throw new Error(`Invalid MCP header: ${name}`);
    }
    if (FORBIDDEN_HEADER_NAMES.has(n.toLowerCase())) {
      throw new Error(`MCP header not allowed: ${n}`);
    }
    out[n] = value;
  }
  return out;
}