import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { Env } from "../env.js";
import {
  MCP_MAX_TOOL_ROUNDS,
  MCP_TOOL_CALL_TIMEOUT_MS,
} from "./constants.js";
import type { ConnectedMcpServer } from "./mcp-chat-session.js";
import {
  formatMcpToolResultContent,
  previewText,
} from "./format-tool-result.js";
import type { OpenAiToolDefinition, ToolRoute } from "./tool-schema.js";
import { parseOpenAiToolName } from "./tool-schema.js";

export type OpenAiToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type LlmChatMessage =
  | { role: "system" | "user"; content: string }
  | {
      role: "assistant";
      content?: string | null;
      tool_calls?: OpenAiToolCall[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

type CompletionChoice = {
  message?: {
    role?: string;
    content?: string | null;
    tool_calls?: OpenAiToolCall[];
  };
  finish_reason?: string;
};

export type ToolLoopSseWriter = (payload: Record<string, unknown>) => void;

function findServer(
  connected: ConnectedMcpServer[],
  serverId: string,
): ConnectedMcpServer | undefined {
  return connected.find((c) => c.config.id === serverId);
}

function emitTokensForText(text: string, write: ToolLoopSseWriter): void {
  const step = 24;
  for (let i = 0; i < text.length; i += step) {
    write({ type: "token", delta: text.slice(i, i + step) });
  }
}

async function callLlmOnce(
  env: Env,
  modelId: string,
  messages: LlmChatMessage[],
  tools: OpenAiToolDefinition[],
  temperature: number,
): Promise<CompletionChoice | undefined> {
  const res = await fetch(`${env.LLM_URL.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelId,
      messages,
      tools,
      tool_choice: "auto",
      stream: false,
      temperature,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`LLM error ${res.status}: ${text.slice(0, 300)}`);
  }

  const json = (await res.json()) as { choices?: CompletionChoice[] };
  return json.choices?.[0];
}

async function executeTool(
  connected: ConnectedMcpServer[],
  route: ToolRoute,
  toolCall: OpenAiToolCall,
  write: ToolLoopSseWriter,
): Promise<{ content: string; ok: boolean; durationMs: number }> {
  const entry = findServer(connected, route.serverId);
  if (!entry) {
    throw new Error(`MCP server ${route.serverName} is not connected`);
  }

  let args: Record<string, unknown> = {};
  const rawArgs = toolCall.function.arguments?.trim();
  if (rawArgs) {
    try {
      args = JSON.parse(rawArgs) as Record<string, unknown>;
    } catch {
      args = { raw: rawArgs };
    }
  }

  write({
    type: "tool_call_start",
    toolCallId: toolCall.id,
    toolName: route.toolName,
    openAiToolName: route.openAiName,
    serverName: route.serverName,
    argumentsPreview: previewText(rawArgs ?? "", 160),
  });

  const start = Date.now();
  try {
    const result = (await entry.client.callTool(
      { name: route.toolName, arguments: args },
      undefined,
      { timeout: MCP_TOOL_CALL_TIMEOUT_MS },
    )) as CallToolResult;
    const content = formatMcpToolResultContent(result);
    const ok = !result.isError;
    const durationMs = Date.now() - start;

    write({
      type: "tool_call_done",
      toolCallId: toolCall.id,
      toolName: route.toolName,
      openAiToolName: route.openAiName,
      serverName: route.serverName,
      ok,
      resultPreview: previewText(content),
      durationMs,
    });

    return { content, ok, durationMs };
  } catch (err) {
    const durationMs = Date.now() - start;
    const message = err instanceof Error ? err.message : "Tool call failed";
    write({
      type: "tool_error",
      toolCallId: toolCall.id,
      toolName: route.toolName,
      message,
    });
    write({
      type: "tool_call_done",
      toolCallId: toolCall.id,
      toolName: route.toolName,
      openAiToolName: route.openAiName,
      serverName: route.serverName,
      ok: false,
      resultPreview: previewText(message),
      durationMs,
    });
    return { content: `Error: ${message}`, ok: false, durationMs };
  }
}

export async function runMcpToolAgentLoop(options: {
  env: Env;
  modelId: string;
  messages: LlmChatMessage[];
  tools: OpenAiToolDefinition[];
  routes: Map<string, ToolRoute>;
  connected: ConnectedMcpServer[];
  temperature: number;
  write: ToolLoopSseWriter;
}): Promise<string> {
  const transcript = [...options.messages];

  for (let round = 0; round < MCP_MAX_TOOL_ROUNDS; round++) {
    const choice = await callLlmOnce(
      options.env,
      options.modelId,
      transcript,
      options.tools,
      options.temperature,
    );

    const message = choice?.message;
    const toolCalls = message?.tool_calls?.filter(
      (t) => t?.type === "function" && t.function?.name,
    );

    if (toolCalls && toolCalls.length > 0) {
      transcript.push({
        role: "assistant",
        content: message?.content ?? null,
        tool_calls: toolCalls,
      });

      for (const toolCall of toolCalls) {
        const route = parseOpenAiToolName(toolCall.function.name, options.routes);
        if (!route) {
          const msg = `Unknown tool: ${toolCall.function.name}`;
          options.write({
            type: "tool_error",
            toolCallId: toolCall.id,
            toolName: toolCall.function.name,
            message: msg,
          });
          transcript.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: `Error: ${msg}`,
          });
          continue;
        }

        const { content } = await executeTool(
          options.connected,
          route,
          toolCall,
          options.write,
        );
        transcript.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content,
        });
      }
      continue;
    }

    const text =
      typeof message?.content === "string" && message.content.trim()
        ? message.content
        : "";

    if (text) {
      emitTokensForText(text, options.write);
      return text;
    }

    if (choice?.finish_reason === "stop") {
      return text;
    }
  }

  throw new Error(
    `Tool loop stopped after ${MCP_MAX_TOOL_ROUNDS} rounds without a final reply`,
  );
}