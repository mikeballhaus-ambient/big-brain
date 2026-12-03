import type { Env } from "../env.js";
import { MCP_MAX_TOOL_RESULT_CHARS } from "../mcp/constants.js";
import { previewText } from "../mcp/format-tool-result.js";
import {
  buildToolCallPointerArguments,
  buildToolRequestActionHint,
  buildToolResultActionHint,
  buildToolResultDigest,
  buildToolResultPointerPayload,
  classifyToolResultOffload,
  formatToolResultPointerMessage,
  type ToolResultOffloadMode,
} from "@big-brain/shared";
import { appendOwmLedgerEvent } from "./owm-ledger-store.js";
import { peekNextOwmTurnIndex } from "./owm-store.js";
import { getEcanEffectiveConfig } from "./ecan-effective.js";
import { isEcanReferenceEnabled } from "./p4-audit.js";

export function toolResultOffloadMode(env: Env): ToolResultOffloadMode {
  return getEcanEffectiveConfig(env).toolResultOffload;
}

export function recordToolExecutionToLedger(input: {
  sessionId: string;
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
  turnIndex: number;
  toolCallId: string;
  toolName: string;
  openAiToolName: string;
  argumentsJson: string;
}): string {
  const argumentsJson = input.argumentsJson ?? "";
  const event = appendOwmLedgerEvent({
    sessionId: input.sessionId,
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

  let offloadCount = 0;
  const toolCalls = input.toolCalls.map((tc) => {
    const rawArgs = tc.function.arguments ?? "";
    const mcpName =
      input.resolveMcpToolName(tc.function.name) ?? tc.function.name;
    const ledgerEventId = recordToolCallRequestToLedger({
      sessionId: input.sessionId!,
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
  // hybrid: ECAN session tabs always pointer (small models / refactor state — full body in ledger)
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

  if (!shouldOffloadToolResultToLedger({
    env: input.env,
    sessionId: input.sessionId,
    fullText,
  })) {
    return { content: fullText, offloaded: false };
  }

  const { ledgerEventId } = recordToolExecutionToLedger({
    sessionId: input.sessionId!,
    turnIndex: input.turnIndex,
    toolCallId: input.toolCallId,
    toolName: input.toolName,
    serverName: input.serverName,
    ok: input.ok,
    fullText,
  });

  const offloadClass = classifyToolResultOffload(input.toolName);
  const digest =
    offloadClass === "stateful"
      ? buildToolResultDigest(input.toolName, fullText)
      : undefined;
  const pointer = buildToolResultPointerPayload({
    ledgerEventId,
    toolName: input.toolName,
    ok: input.ok,
    byteLen: fullText.length,
    actionHint: buildToolResultActionHint({
      toolName: input.toolName,
      toolArgs: input.toolArgs,
      fullText,
    }),
    offloadClass,
    digest,
  });
  return {
    content: formatToolResultPointerMessage(pointer),
    offloaded: true,
  };
}

/** Turn index for in-flight chat (matches checkpoint index on commit). */
export function currentOwmTurnIndexForSession(sessionId: string): number {
  return peekNextOwmTurnIndex(sessionId);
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