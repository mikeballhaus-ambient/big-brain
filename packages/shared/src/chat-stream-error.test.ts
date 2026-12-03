import { describe, expect, it } from "vitest";
import { classifyProgramAuditDenyReason } from "./chat-stream-error.js";

describe("classifyProgramAuditDenyReason", () => {
  it("labels template fit denials", () => {
    expect(classifyProgramAuditDenyReason("Too many MCP servers for template")).toBe(
      "program_template_fit",
    );
  });

  it("labels memory key denials", () => {
    expect(
      classifyProgramAuditDenyReason("Memory write key checkpoint not in template"),
    ).toBe("program_template_memory");
  });
});