import { describe, expect, it } from "vitest";
import { buildRagSystemPrompt } from "./rag-prompt.js";

describe("buildRagSystemPrompt", () => {
  const base = "Base companion instructions.";

  it("returns base only when retrieval is off (no hits, no active datasets)", () => {
    const out = buildRagSystemPrompt(base, [], undefined, undefined, [], {
      mcpToolsEnabled: true,
    });
    expect(out).toBe(base);
    expect(out).not.toMatch(/Retrieval enabled/i);
    expect(out).not.toMatch(/RAG \+ MCP/i);
    expect(out).not.toMatch(/Retrieved knowledge/i);
  });

  it("includes no-hits tail when active dataset names are set", () => {
    const out = buildRagSystemPrompt(base, [], undefined, undefined, [
      "Guide pack",
    ]);
    expect(out).toContain("Retrieval enabled this turn for: Guide pack.");
    expect(out).toMatch(/No excerpts matched/i);
  });
});