import { describe, expect, it } from "vitest";
import { bindChatTabSessionOnTodoToolArgs } from "./chat-tool-loop.js";

const TAB = "aaaaaaaa-bbbb-4ccc-dddd-eeeeeeeeeeee";

describe("bindChatTabSessionOnTodoToolArgs", () => {
  it("overrides sessionId on todo_add", () => {
    const out = bindChatTabSessionOnTodoToolArgs(
      "todo_add",
      { sessionId: "00000000-0000-4000-8000-000000000001", items: [] },
      TAB,
    );
    expect(out.sessionId).toBe(TAB);
  });

  it("leaves non-todo tools unchanged", () => {
    const args = { path: "/data/foo" };
    expect(
      bindChatTabSessionOnTodoToolArgs("read_text_file", args, TAB),
    ).toBe(args);
  });
});