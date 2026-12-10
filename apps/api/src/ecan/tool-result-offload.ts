import type { Env } from "../env.js";
import { MCP_MAX_TOOL_RESULT_CHARS } from "../mcp/constants.js";
import { previewText } from "../mcp/format-tool-result.js";
import {
  buildToolCallPointerArguments,
  buildToolRequestActionHint,
  type ToolResultOffloadMode,
} from "@big-brain/shared";
import { renderAndLedgerToolResult } from "@ecan-framework/node";
import { appendOwmLedgerEvent } from "./owm-ledger-store.js";
import { peekNextOwmTurnIndex } from "./owm-store.js";
import { getEcanEffectiveConfig } from "./ecan-effective.js";
import { isEcanReferenceEnabled } from "./p4-audit.js";
import { resolveBbOwmContext } from "./bb-owm-session-scope.js";
import { getBbEcanRuntime, getBbToolRegistry } from "./bb-ecan-runtime.js";
import { recordBbToolPointer } from "./tool-pointer-ring.js";

export function toolResultOffloadMode(env: Env): ToolResultOffloadMode {
  return getEcanEffectiveConfig(env).toolResultOffload;
}

export function recordToolExecutionToLedger(input: {
  sessionId: string;
  agentScope?: string;
  turnIndex: number;
  toolCallId: string;
  toolName: string;
  serverName?: string;
  ok: boolean;
  fullText: string;
}): { ledgerEventId: string; preview: string } {
  const fullText = input.fullText.slice(0, MCP_MAX_TOOL_RESULT_CHARS);
  const preview = previewText(fullText, 320);
  const event = appendOwmLedgerEvent({
    sessionId: input.sessionId,
    agentScope: input.agentScope,
    turnIndex: input.turnIndex,
    eventType: "tool_execution",
    payload: {
      toolCallId: input.toolCallId,
      toolName: input.toolName,
      serverName: input.serverName,
      ok: input.ok,
      preview,
      fullText,
      byteLen: fullText.length,
      provenance: "tool",
    },
  });
  return { ledgerEventId: event.id, preview };
}

export type CompactableToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export function recordToolCallRequestToLedger(input: {
  sessionId: string;
  agentScope?: string;
  turnIndex: number;
  toolCallId: string;
  toolName: string;
  openAiToolName: string;
  argumentsJson: string;
}): string {
  const argumentsJson = input.argumentsJson ?? "";
  const event = appendOwmLedgerEvent({
    sessionId: input.sessionId,
    agentScope: input.agentScope,
    turnIndex: input.turnIndex,
    eventType: "tool_call_request",
    payload: {
      toolCallId: input.toolCallId,
      toolName: input.toolName,
      openAiToolName: input.openAiToolName,
      arguments: argumentsJson,
      byteLen: argumentsJson.length,
      provenance: "tool",
    },
  });
  return event.id;
}

export function compactAssistantToolCallsForLlm(input: {
  env: Env;
  sessionId: string | undefined;
  turnIndex: number;
  toolCalls: CompactableToolCall[];
  resolveMcpToolName: (openAiToolName: string) => string | undefined;
}): { toolCalls: CompactableToolCall[]; offloadCount: number } {
  if (
    !input.sessionId ||
    !isEcanReferenceEnabled(input.env) ||
    toolResultOffloadMode(input.env) === "inline"
  ) {
    return { toolCalls: input.toolCalls, offloadCount: 0 };
  }

  const ctx = resolveBbOwmContext(input.sessionId);
  let offloadCount = 0;
  const toolCalls = input.toolCalls.map((tc) => {
    const rawArgs = tc.function.arguments ?? "";
    const mcpName =
      input.resolveMcpToolName(tc.function.name) ?? tc.function.name;
    const ledgerEventId = recordToolCallRequestToLedger({
      sessionId: ctx.owmSessionId,
      agentScope: ctx.agentScope,
      turnIndex: input.turnIndex,
      toolCallId: tc.id,
      toolName: mcpName,
      openAiToolName: tc.function.name,
      argumentsJson: rawArgs,
    });
    const actionHint = buildToolRequestActionHint(mcpName, rawArgs);
    offloadCount += 1;
    return {
      ...tc,
      function: {
        name: tc.function.name,
        arguments: buildToolCallPointerArguments({
          owmLedgerId: ledgerEventId,
          toolCallId: tc.id,
          actionHint,
        }),
      },
    };
  });
  return { toolCalls, offloadCount };
}

export function shouldOffloadToolResultToLedger(input: {
  env: Env;
  sessionId: string | undefined;
  fullText: string;
}): boolean {
  const mode = toolResultOffloadMode(input.env);
  if (mode === "inline" || !input.sessionId || !isEcanReferenceEnabled(input.env)) {
    return false;
  }
  if (mode === "pointer") return true;
  return true;
}

export function formatToolContentForLlm(input: {
  env: Env;
  sessionId: string | undefined;
  turnIndex: number;
  toolCallId: string;
  toolName: string;
  serverName?: string;
  ok: boolean;
  fullText: string;
  toolArgs?: Record<string, unknown>;
}): { content: string; offloaded: boolean } {
  const fullText = input.fullText;

  if (
    !shouldOffloadToolResultToLedger({
      env: input.env,
      sessionId: input.sessionId,
      fullText,
    })
  ) {
    return { content: fullText, offloaded: false };
  }

  const ctx = resolveBbOwmContext(input.sessionId!);
  const mode = toolResultOffloadMode(input.env);
  const runtime = getBbEcanRuntime(input.env);
  const rendered = renderAndLedgerToolResult({
    toolName: input.toolName,
    fullText,
    offloadMode: mode,
    adapter: runtime.tools,
    registry: getBbToolRegistry(),
    sessionId: ctx.owmSessionId,
    agentScope: ctx.agentScope,
    turnIndex: input.turnIndex,
    eventType: "tool_result",
    extraPayload: {
      toolCallId: input.toolCallId,
      serverName: input.serverName,
      toolArgs: input.toolArgs,
    },
  });

  if (rendered.ledgerEventId) {
    let ok = input.ok;
    if (rendered.digest && typeof rendered.digest.ok === "boolean") {
      ok = rendered.digest.ok;
    }
    recordBbToolPointer(ctx.owmSessionId, {
      ledgerEventId: rendered.ledgerEventId,
      turnIndex: input.turnIndex,
      toolName: input.toolName,
      ok,
      byteLen: fullText.length,
      digestSummary: rendered.digestSummary,
      ...(ctx.agentScope ? { agentId: ctx.agentScope } : {}),
    });
  }

  return {
    content: rendered.modelText,
    offloaded: rendered.offloaded,
  };
}

/** Turn index for in-flight chat (matches checkpoint index on commit). */
export function currentOwmTurnIndexForSession(
  chatTabSessionId: string,
): number {
  const ctx = resolveBbOwmContext(chatTabSessionId);
  return peekNextOwmTurnIndex(ctx.owmSessionId, ctx.agentScope);
}

export function llmTranscriptCharEstimate(
  messages: {
    role: string;
    content?: string | null;
    tool_calls?: unknown;
    tool_call_id?: string;
  }[],
): number {
  let n = 0;
  for (const m of messages) {
    if (m.role === "tool") {
      n += (m.content ?? "").length;
      if (m.tool_call_id) n += m.tool_call_id.length;
    } else if (m.role === "assistant") {
      n += (m.content ?? "").length;
      if (m.tool_calls) {
        n += JSON.stringify(m.tool_calls).length;
      }
    } else {
      n += (m.content ?? "").length;
    }
  }
  return n;
}
