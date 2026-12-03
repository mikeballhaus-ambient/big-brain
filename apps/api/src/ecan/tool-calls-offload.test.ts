import { describe, expect, it, vi } from "vitest";
import {
  compactAssistantToolCallsForLlm,
  formatToolContentForLlm,
} from "./tool-result-offload.js";
import type { Env } from "../env.js";

vi.mock("./owm-ledger-store.js", () => ({
  appendOwmLedgerEvent: () => ({ id: "ledger-1111-1111-1111-111111111111" }),
}));

vi.mock("./p4-audit.js", () => ({
  isEcanReferenceEnabled: () => true,
}));

vi.mock("./ecan-effective.js", () => ({
  getEcanEffectiveConfig: () => ({
    toolResultOffload: process.env.BB_ECAN_TOOL_RESULT_OFFLOAD ?? "hybrid",
  }),
}));

function envWithMode(mode: string): Env {
  process.env.BB_ECAN_TOOL_RESULT_OFFLOAD = mode;
  return {
    DATA_DIR: "/tmp",
    LLM_URL: "http://127.0.0.1:8000",
  } as Env;
}

describe("compactAssistantToolCallsForLlm", () => {
  it("replaces arguments with ledger pointers in hybrid mode", () => {
    const before = [
      {
        id: "call_1",
        type: "function" as const,
        function: {
          name: "Session_todos__todo_remove",
          arguments: JSON.stringify({ cancelAllOpen: true }),
        },
      },
    ];
    const { toolCalls, offloadCount } = compactAssistantToolCallsForLlm({
      env: envWithMode("hybrid"),
      sessionId: "00000000-0000-4000-8000-000000000001",
      turnIndex: 0,
      toolCalls: before,
      resolveMcpToolName: () => "todo_remove",
    });
    expect(offloadCount).toBe(1);
    const parsed = JSON.parse(toolCalls[0]!.function.arguments) as {
      owmLedgerId: string;
      recallTool: string;
      actionHint: string;
    };
    expect(parsed.recallTool).toBe("memory_ledger_get");
    expect(parsed.actionHint).toContain("cancel");
    expect(parsed.owmLedgerId).toBe("ledger-1111-1111-1111-111111111111");
  });
});

describe("formatToolContentForLlm digests", () => {
  it("attaches stateful digest with full todo ids", () => {
    const todoId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    const { content, offloaded } = formatToolContentForLlm({
      env: envWithMode("hybrid"),
      sessionId: "00000000-0000-4000-8000-000000000001",
      turnIndex: 0,
      toolCallId: "call_list",
      toolName: "todo_list",
      ok: true,
      fullText: JSON.stringify({
        sessionId: "00000000-0000-4000-8000-000000000001",
        todos: [{ id: todoId, title: "Buy milk", status: "pending" }],
      }),
    });
    expect(offloaded).toBe(true);
    const parsed = JSON.parse(content) as {
      offloadClass: string;
      digest: { todos: { id: string }[] };
      recallTool: string;
    };
    expect(parsed.offloadClass).toBe("stateful");
    expect(parsed.digest.todos[0]!.id).toBe(todoId);
    expect(parsed.recallTool).toBe("memory_ledger_get");
  });

  it("keeps opaque tools pointer-only", () => {
    const { content } = formatToolContentForLlm({
      env: envWithMode("hybrid"),
      sessionId: "00000000-0000-4000-8000-000000000001",
      turnIndex: 0,
      toolCallId: "call_read",
      toolName: "read_text_file",
      ok: true,
      fullText: "x".repeat(2000),
    });
    const parsed = JSON.parse(content) as {
      offloadClass: string;
      digest?: unknown;
    };
    expect(parsed.offloadClass).toBe("opaque");
    expect(parsed.digest).toBeUndefined();
  });
});