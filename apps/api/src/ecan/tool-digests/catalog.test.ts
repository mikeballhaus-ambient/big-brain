import { describe, expect, it } from "vitest";
import {
  BB_TOOL_DIGEST_MODULES,
  MCP_FS_DIGEST_TOOL_NAMES,
  ensureDigestModuleForTool,
  bbDigestCatalogToolNames,
} from "./catalog.js";
import { getBbToolRegistry, registerMcpToolsWithBbEcan } from "../bb-ecan-runtime.js";

describe("BB tool digest catalog", () => {
  it("covers seeded FS + todo + neural + delegation tools", () => {
    const names = new Set(bbDigestCatalogToolNames());
    expect(names.has("todo_list")).toBe(true);
    expect(names.has("memory_ledger_get")).toBe(true);
    expect(names.has("delegation_request_tab")).toBe(true);
    for (const n of MCP_FS_DIGEST_TOOL_NAMES) {
      expect(names.has(n)).toBe(true);
    }
  });

  it("ensures digests before registry register for unknown tools", () => {
    ensureDigestModuleForTool("custom_mcp_widget");
    expect(BB_TOOL_DIGEST_MODULES.custom_mcp_widget).toBeDefined();
    registerMcpToolsWithBbEcan(["custom_mcp_widget", "todo_list"]);
    const reg = getBbToolRegistry();
    expect(reg.tools.has("custom_mcp_widget")).toBe(true);
    expect(reg.tools.has("todo_list")).toBe(true);
    const tool = reg.tools.get("todo_list");
    expect(typeof tool?.buildDigest).toBe("function");
    expect(typeof tool?.digestSummary).toBe("function");
  });
});
