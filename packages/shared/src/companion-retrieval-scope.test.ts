import { describe, expect, it } from "vitest";
import {
  COMPANION_GLOBAL_BASE_PROMPT,
  COMPANION_GLOBAL_BASE_PROMPT_NO_RAG,
  STANDARD_VOICE_DESCRIPTION,
  buildVoiceSystemPrompt,
} from "./companion-voice.js";
import {
  formatMcpToolsSystemBlock,
  omitRetrievalKnowledgeFromSystemPrompt,
} from "./companion-voice.js";

describe("omitRetrievalKnowledgeFromSystemPrompt", () => {
  it("strips default base and Standard voice retrieval wording", () => {
    const full = buildVoiceSystemPrompt(
      COMPANION_GLOBAL_BASE_PROMPT,
      STANDARD_VOICE_DESCRIPTION,
    );
    const out = omitRetrievalKnowledgeFromSystemPrompt(full);
    expect(out).not.toMatch(/retrieved knowledge/i);
    expect(out).not.toMatch(/attached knowledge/i);
    expect(out).not.toMatch(/excerpt/i);
    expect(out).toContain(COMPANION_GLOBAL_BASE_PROMPT_NO_RAG.slice(0, 40));
    expect(out).toMatch(/MCP tools enabled/i);
  });
});

describe("formatMcpToolsSystemBlock retrievalActive", () => {
  it("omits RAG references when retrieval is off", () => {
    const block = formatMcpToolsSystemBlock(["Session todos"], undefined, {
      retrievalActive: false,
    });
    expect(block).not.toMatch(/retrieved knowledge/i);
    expect(block).not.toMatch(/RAG datasets/i);
    expect(block).not.toMatch(/Filesystem/i);
    expect(block).toMatch(/Session todos/);
  });

  it("does not duplicate callable tool catalog when tools are in the API request", () => {
    const block = formatMcpToolsSystemBlock(
      ["Session todos"],
      [{ openAiName: "Session_todos__todo_add", description: "Add todos" }],
      { retrievalActive: false, toolsProvidedInRequest: true },
    );
    expect(block).not.toMatch(/Callable tools this turn/i);
    expect(block).not.toMatch(/Session_todos__todo_add:/);
  });

  it("compact MCP block is shorter than full connector catalog", () => {
    const full = formatMcpToolsSystemBlock(["Filesystem", "Session todos"], undefined, {
      retrievalActive: true,
      toolsProvidedInRequest: true,
    });
    const compact = formatMcpToolsSystemBlock(
      ["Filesystem", "Session todos"],
      undefined,
      {
        retrievalActive: true,
        toolsProvidedInRequest: true,
        compact: true,
      },
    );
    expect(compact.length).toBeLessThan(full.length);
    expect(compact).toMatch(/tool_calls/);
    expect(compact).not.toMatch(/Filesystem \(read-only/);
  });
});