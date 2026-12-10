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
  ecanAssurancePolicy: () => ({ id: "standard" }),
}));

vi.mock("./ecan-effective.js", () => ({
  getEcanEffectiveConfig: () => ({
    toolResultOffload: process.env.BB_ECAN_TOOL_RESULT_OFFLOAD ?? "hybrid",
  }),
}));

vi.mock("./bb-owm-session-scope.js", () => ({
  resolveBbOwmContext: (chatTabSessionId: string) => ({
    owmSessionId: chatTabSessionId,
    agentScope: "companion",
    chatTabSessionId,
  }),
}));

vi.mock("./bb-ecan-runtime.js", () => ({
  getBbEcanRuntime: () => ({
    tools: {
      classifyOffload: (name: string) =>
        name.includes("todo") ? "stateful" : "opaque",
      recallToolName: "memory_ledger_get",
      buildDigest: (toolName: string, fullText: string) => {
        if (!toolName.includes("todo")) return undefined;
        try {
          const parsed = JSON.parse(fullText) as {
            todos?: { id: string; title: string; status: string }[];
          };
          if (parsed.todos) return { ok: true, todos: parsed.todos };
        } catch {
          /* ignore */
        }
        return { ok: true, note: "stateful" };
      },
    },
    registry: undefined,
  }),
  getBbToolRegistry: () => ({ tools: new Map() }),
}));

vi.mock("./tool-pointer-ring.js", () => ({
  recordBbToolPointer: () => undefined,
}));

vi.mock("@ecan-framework/node", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ecan-framework/node")>();
  return {
    ...actual,
    renderAndLedgerToolResult: (input: {
      toolName: string;
      fullText: string;
      offloadMode: string;
    }) => {
      if (input.offloadMode === "inline") {
        return {
          modelText: input.fullText,
          klass: "inline",
          offloaded: false,
        };
      }
      let digest: { ok: boolean; todos?: unknown[]; note?: string } | undefined;
      try {
        const parsed = JSON.parse(input.fullText) as {
          todos?: { id: string; title: string; status: string }[];
        };
        if (input.toolName.includes("todo") && parsed.todos) {
          digest = { ok: true, todos: parsed.todos };
        } else if (input.toolName.includes("todo")) {
          digest = { ok: true, note: "stateful" };
        }
      } catch {
        digest = undefined;
      }
      const offloadClass = input.toolName.includes("todo")
        ? "stateful"
        : "opaque";
      return {
        modelText: JSON.stringify({
          owmLedgerId: "ledger-1111-1111-1111-111111111111",
          tool: input.toolName,
          ok: true,
          offloadClass,
          digest,
        }),
        ledgerEventId: "ledger-1111-1111-1111-111111111111",
        digestSummary: `${input.toolName} digest`,
        klass: offloadClass,
        digest,
        offloaded: true,
      };
    },
  };
});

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
    };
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
      toolCallId: "call_1",
      toolName: "todo_list",
      ok: true,
      fullText: JSON.stringify({
        todos: [{ id: todoId, title: "Buy milk", status: "pending" }],
      }),
    });
    expect(offloaded).toBe(true);
    const parsed = JSON.parse(content) as {
      offloadClass: string;
      digest: { todos: { id: string }[] };
    };
    expect(parsed.offloadClass).toBe("stateful");
    expect(parsed.digest.todos[0]!.id).toBe(todoId);
  });

  it("uses opaque class for filesystem tools", () => {
    const { content, offloaded } = formatToolContentForLlm({
      env: envWithMode("hybrid"),
      sessionId: "00000000-0000-4000-8000-000000000001",
      turnIndex: 0,
      toolCallId: "call_2",
      toolName: "read_text_file",
      ok: true,
      fullText: "x".repeat(500),
    });
    expect(offloaded).toBe(true);
    const parsed = JSON.parse(content) as {
      offloadClass: string;
      digest?: unknown;
    };
    expect(parsed.offloadClass).toBe("opaque");
  });
});
