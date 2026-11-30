import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MCP_MAX_TOOL_RESULT_CHARS } from "./constants.js";

export function formatMcpToolResultContent(result: CallToolResult): string {
  const parts: string[] = [];
  for (const block of result.content ?? []) {
    if (block.type === "text" && typeof block.text === "string") {
      parts.push(block.text);
    } else {
      parts.push(JSON.stringify(block));
    }
  }
  if (result.isError) {
    const body = parts.join("\n") || "Tool reported an error";
    return `Error: ${body}`.slice(0, MCP_MAX_TOOL_RESULT_CHARS);
  }
  const joined = parts.join("\n") || "(empty tool result)";
  return joined.slice(0, MCP_MAX_TOOL_RESULT_CHARS);
}

export function previewText(text: string, max = 240): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max)}…`;
}