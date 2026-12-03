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
  toolResultPreviewForChat,
} from "./format-tool-result.js";
import type { OpenAiToolDefinition, ToolRoute } from "./tool-schema.js";
import { parseOpenAiToolName } from "./tool-schema.js";
import { splitAssistantEpisodicSnapshot } from "@big-brain/shared";
import { withLlmChatSlot } from "../llm/chat-serial-queue.js";
import {
  isMcpConnectionClosedError,
  McpServerToolError,
} from "./mcp-connection-errors.js";
import { mcpLog, mcpLogFailure } from "./mcp-debug-log.js";
import { mcpRuntimePool } from "./mcp-runtime-pool.js";
import {
  appendChatPromptDebugToolRound,
  isChatPromptDebugEnabled,
} from "../ecan/chat-prompt-debug-log.js";
import {
  compactAssistantToolCallsForLlm,
  currentOwmTurnIndexForSession,
  formatToolContentForLlm,
  llmTranscriptCharEstimate,
} from "../ecan/tool-result-offload.js";
import { estimatePromptTokens } from "../ecan/plane-manifest.js";

const SESSION_TODO_TOOL_NAMES = new Set([
  "todo_list",
  "todo_add",
  "todo_set_status",
  "todo_remove",
]);

/** Host binds todo MCP calls to the chat tab id (models often pass the wrong UUID). */
export function bindChatTabSessionOnTodoToolArgs(
  toolName: string,
  args: Record<string, unknown>,
  chatTabSessionId: string | undefined,
): Record<string, unknown> {
  const sid = chatTabSessionId?.trim();
  if (!sid || !SESSION_TODO_TOOL_NAMES.has(toolName)) return args;
  return { ...args, sessionId: sid };
}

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

/** Tool-loop completions are non-streaming; unbound max_tokens can look "stuck" for many minutes. */
const MCP_TOOL_LOOP_DEFAULT_MAX_OUT = 2048;

async function callLlmOnce(
  env: Env,
  modelId: string,
  messages: LlmChatMessage[],
  tools: OpenAiToolDefinition[],
  temperature: number,
  maxOutputTokens: number = MCP_TOOL_LOOP_DEFAULT_MAX_OUT,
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
      max_tokens: Math.max(256, Math.min(maxOutputTokens, 8192)),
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
  env: Env,
  connected: ConnectedMcpServer[],
  route: ToolRoute,
  toolCall: OpenAiToolCall,
  write: ToolLoopSseWriter,
  chatTabSessionId?: string,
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
  args = bindChatTabSessionOnTodoToolArgs(route.toolName, args, chatTabSessionId);

  write({
    type: "tool_call_start",
    toolCallId: toolCall.id,
    toolName: route.toolName,
    openAiToolName: route.openAiName,
    serverName: route.serverName,
    argumentsPreview: previewText(rawArgs ?? "", 160),
  });

  const start = Date.now();
  const runCall = async (clientEntry: ConnectedMcpServer) =>
    (await clientEntry.client.callTool(
      { name: route.toolName, arguments: args },
      undefined,
      { timeout: MCP_TOOL_CALL_TIMEOUT_MS },
    )) as CallToolResult;

  try {
    let active = entry;
    let result: CallToolResult;
    try {
      result = await runCall(active);
    } catch (firstErr) {
      if (!isMcpConnectionClosedError(firstErr)) {
        mcpLogFailure("MCP callTool failed", active.config, firstErr, {
          toolName: route.toolName,
        });
        throw new McpServerToolError(
          firstErr instanceof Error ? firstErr.message : "callTool failed",
          active.config,
        );
      }
      mcpLog("warn", "MCP callTool connection closed — reconnecting", {
        serverId: route.serverId,
        serverName: route.serverName,
        toolName: route.toolName,
      });
      await mcpRuntimePool.evict(route.serverId);
      active = await mcpRuntimePool.acquire(active.config, env);
      const idx = connected.findIndex((c) => c.config.id === route.serverId);
      if (idx >= 0) connected[idx] = active;
      result = await runCall(active);
    }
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
      resultPreview: toolResultPreviewForChat(content),
      durationMs,
    });

    return { content, ok, durationMs };
  } catch (err) {
    const durationMs = Date.now() - start;
    if (err instanceof McpServerToolError) {
      throw err;
    }
    const message = err instanceof Error ? err.message : "Tool call failed";
    mcpLogFailure("MCP callTool failed after reconnect", entry.config, err, {
      toolName: route.toolName,
    });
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
      resultPreview: toolResultPreviewForChat(message),
      durationMs,
    });
    return { content: `Error: ${message}`, ok: false, durationMs };
  }
}

export type ToolAuditCallback = (input: {
  openAiToolName: string;
  routeKnown: boolean;
  mcpServerId?: string;
  mcpToolName?: string;
  arguments?: Record<string, unknown>;
}) => { allow: boolean; reason?: string };

export type McpToolLoopResult = {
  assistantText: string;
  toolNamesUsed: string[];
  toolRoundCount: number;
  p4BlockedCount: number;
  spawnBlocked: boolean;
  /** Sum of char/4 prefill estimates over each LLM call (ECAN path tool bodies). */
  llmPrefillTokensActualSum: number;
  /** Same rounds with full inline tool bodies (chip baseline for tool rounds). */
  llmPrefillTokensHypotheticalSum: number;
  toolResultOffloadCount: number;
  toolCallOffloadCount: number;
};

export async function runMcpToolAgentLoop(options: {
  env: Env;
  modelId: string;
  messages: LlmChatMessage[];
  tools: OpenAiToolDefinition[];
  routes: Map<string, ToolRoute>;
  connected: ConnectedMcpServer[];
  temperature: number;
  /** Cap non-streaming tool-loop completions (default 2048). */
  maxOutputTokens?: number;
  write: ToolLoopSseWriter;
  auditTool?: ToolAuditCallback;
  stripEcanEpisodicFromStream?: boolean;
  /** Chat tab session id (`ecanSessionId` from stream request). */
  chatTabSessionId?: string;
  /** When BB_ECAN_CHAT_PROMPT_DEBUG=1, writes each LLM request body to DATA_DIR. */
  promptDebugTurnId?: string;
}): Promise<McpToolLoopResult> {
  return withLlmChatSlot(async () => {
  const transcript = [...options.messages];
  const hypothetical: LlmChatMessage[] = options.messages.map((m) => ({
    ...m,
    ...(m.role === "assistant" && "tool_calls" in m
      ? { tool_calls: m.tool_calls ? [...m.tool_calls] : undefined }
      : {}),
  }));
  const promptDebug = isChatPromptDebugEnabled(options.env);
  const toolNamesUsed: string[] = [];
  let toolRoundCount = 0;
  let p4BlockedCount = 0;
  let spawnBlocked = false;
  let llmPrefillTokensActualSum = 0;
  let llmPrefillTokensHypotheticalSum = 0;
  let toolResultOffloadCount = 0;
  let toolCallOffloadCount = 0;
  const turnIndex = options.chatTabSessionId
    ? currentOwmTurnIndexForSession(options.chatTabSessionId)
  : 0;

  const accumulateRoundPrefill = () => {
    llmPrefillTokensActualSum += estimatePromptTokens(
      llmTranscriptCharEstimate(transcript),
    );
    llmPrefillTokensHypotheticalSum += estimatePromptTokens(
      llmTranscriptCharEstimate(hypothetical),
    );
  };

  for (let round = 0; round < MCP_MAX_TOOL_ROUNDS; round++) {
    accumulateRoundPrefill();
    if (promptDebug && options.promptDebugTurnId) {
      void appendChatPromptDebugToolRound(options.env, {
        ecanSessionId: options.chatTabSessionId,
        turnId: options.promptDebugTurnId,
        round,
        phase: "initial",
        messages: transcript,
        baselineMessages: hypothetical,
        modelId: options.modelId,
        temperature: options.temperature,
        toolNames: options.tools.map((t) => t.function.name),
      }).catch(() => {});
    }
    const choice = await callLlmOnce(
      options.env,
      options.modelId,
      transcript,
      options.tools,
      options.temperature,
      options.maxOutputTokens ?? MCP_TOOL_LOOP_DEFAULT_MAX_OUT,
    );

    const message = choice?.message;
    const toolCalls = message?.tool_calls?.filter(
      (t) => t?.type === "function" && t.function?.name,
    );

    if (toolCalls && toolCalls.length > 0) {
      toolRoundCount += 1;
      const assistantMsg: LlmChatMessage = {
        role: "assistant",
        content: message?.content ?? null,
        tool_calls: toolCalls,
      };
      transcript.push(assistantMsg);
      hypothetical.push({
        role: "assistant",
        content: message?.content ?? null,
        tool_calls: toolCalls,
      });

      for (const toolCall of toolCalls) {
        let parsedArgs: Record<string, unknown> = {};
        const rawArgs = toolCall.function.arguments?.trim();
        if (rawArgs) {
          try {
            parsedArgs = JSON.parse(rawArgs) as Record<string, unknown>;
          } catch {
            parsedArgs = { raw: rawArgs };
          }
        }

        const route = parseOpenAiToolName(toolCall.function.name, options.routes);
        if (!route) {
          const msg = `Unknown tool: ${toolCall.function.name}`;
          p4BlockedCount += 1;
          options.write({
            type: "tool_error",
            toolCallId: toolCall.id,
            toolName: toolCall.function.name,
            message: msg,
          });
          const errBody = `Error: ${msg}`;
          transcript.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: errBody,
          });
          hypothetical.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: errBody,
          });
          continue;
        }

        parsedArgs = bindChatTabSessionOnTodoToolArgs(
          route.toolName,
          parsedArgs,
          options.chatTabSessionId,
        );

        if (options.auditTool) {
          const verdict = options.auditTool({
            openAiToolName: toolCall.function.name,
            routeKnown: true,
            mcpServerId: route.serverId,
            mcpToolName: route.toolName,
            arguments: parsedArgs,
          });
          if (!verdict.allow) {
            p4BlockedCount += 1;
            if (verdict.reason?.includes("zero-spawn")) spawnBlocked = true;
            const msg =
              verdict.reason ??
              "This tool call was blocked by the app's security policy.";
            options.write({
              type: "tool_error",
              toolCallId: toolCall.id,
              toolName: route.toolName,
              message: msg,
            });
            options.write({
              type: "tool_call_done",
              toolCallId: toolCall.id,
              toolName: route.toolName,
              openAiToolName: route.openAiName,
              serverName: route.serverName,
              ok: false,
              resultPreview: msg.slice(0, 200),
              durationMs: 0,
            });
            const errBody = `Error: ${msg}`;
            transcript.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: errBody,
            });
            hypothetical.push({
              role: "tool",
              tool_call_id: toolCall.id,
              content: errBody,
            });
            continue;
          }
        }

        toolNamesUsed.push(route.toolName);

        const { content: fullText, ok } = await executeTool(
          options.env,
          options.connected,
          route,
          toolCall,
          options.write,
          options.chatTabSessionId,
        );
        const formatted = formatToolContentForLlm({
          env: options.env,
          sessionId: options.chatTabSessionId,
          turnIndex,
          toolCallId: toolCall.id,
          toolName: route.toolName,
          serverName: route.serverName,
          ok,
          fullText,
          toolArgs: parsedArgs,
        });
        if (formatted.offloaded) toolResultOffloadCount += 1;
        transcript.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: formatted.content,
        });
        hypothetical.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: fullText,
        });
      }

      const assistantIdx = transcript.length - toolCalls.length - 1;
      const assistantEntry = transcript[assistantIdx];
      if (
        assistantEntry?.role === "assistant" &&
        assistantEntry.tool_calls?.length
      ) {
        const { toolCalls: compacted, offloadCount } =
          compactAssistantToolCallsForLlm({
            env: options.env,
            sessionId: options.chatTabSessionId,
            turnIndex,
            toolCalls: assistantEntry.tool_calls,
            resolveMcpToolName: (openAiName) =>
              parseOpenAiToolName(openAiName, options.routes)?.toolName,
          });
        transcript[assistantIdx] = { ...assistantEntry, tool_calls: compacted };
        toolCallOffloadCount += offloadCount;
      }

      continue;
    }

    const text =
      typeof message?.content === "string" && message.content.trim()
        ? message.content
        : "";

    if (text) {
      const toStream = options.stripEcanEpisodicFromStream
        ? splitAssistantEpisodicSnapshot(text).publicText
        : text;
      emitTokensForText(toStream, options.write);
      return {
        assistantText: text,
        toolNamesUsed,
        toolRoundCount,
        p4BlockedCount,
        spawnBlocked,
        llmPrefillTokensActualSum,
        llmPrefillTokensHypotheticalSum,
        toolResultOffloadCount,
        toolCallOffloadCount,
      };
    }

    if (choice?.finish_reason === "stop") {
      return {
        assistantText: text,
        toolNamesUsed,
        toolRoundCount,
        p4BlockedCount,
        spawnBlocked,
        llmPrefillTokensActualSum,
        llmPrefillTokensHypotheticalSum,
        toolResultOffloadCount,
        toolCallOffloadCount,
      };
    }
  }

  throw new Error(
    `Tool loop stopped after ${MCP_MAX_TOOL_ROUNDS} rounds without a final reply`,
  );
  });
}