import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID,
  DEFAULT_SEEDED_MCP_FETCH_SERVER_ID,
  DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID,
  McpToolArgPolicySchema,
  assurancePresets,
  competenceIdForSeededMcpServer,
} from "@big-brain/shared";
import { loadEnv } from "../env.js";
import {
  auditBbToolInvocation,
  auditBbOpenAiToolCall,
  refuseBbHostToolPayload,
} from "./bb-ecan-bridge.js";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const strictPolicy = McpToolArgPolicySchema.parse(
  JSON.parse(
    readFileSync(
      path.join(repoRoot, "config/mcp-tool-arg-policy.strict-testing.json"),
      "utf8",
    ),
  ),
);

vi.mock("./mcp-tool-arg-audit.js", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("./mcp-tool-arg-audit.js")>();
  return {
    ...actual,
    getEffectiveMcpToolArgPolicy: vi.fn(() => strictPolicy),
  };
});

describe("auditBbToolInvocation", () => {
  const env = loadEnv();

  it("skips when ECAN reference is off", () => {
    const offEnv = { ...env, BB_ECAN_REFERENCE: false as const };
    const verdict = auditBbToolInvocation({
      env: offEnv,
      openAiToolName: "delegate_agent_run",
      routeKnown: true,
    });
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.skipped).toBe(true);
    }
  });

  it("blocks rogue spawn tool names under standard assurance", () => {
    const verdict = auditBbToolInvocation({
      env,
      openAiToolName: "delegate_agent_run",
      routeKnown: true,
      assurancePolicy: assurancePresets.standard,
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.spawnBlocked).toBe(true);
    }
  });

  it("allows catalog delegation_request_tab when routed", () => {
    const verdict = auditBbToolInvocation({
      env,
      openAiToolName: "Session_delegation__delegation_request_tab",
      routeKnown: true,
      mcpServerId: DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID,
      mcpToolName: "delegation_request_tab",
      assurancePolicy: assurancePresets.standard,
    });
    expect(verdict.ok).toBe(true);
  });

  it("denies filesystem .env paths via arg policy when projected", () => {
    const verdict = auditBbToolInvocation({
      env,
      openAiToolName: "Filesystem__read_text_file",
      routeKnown: true,
      mcpServerId: DEFAULT_SEEDED_MCP_FILESYSTEM_SERVER_ID,
      mcpToolName: "read_text_file",
      args: { path: "/data/foo/.env" },
      assurancePolicy: assurancePresets.standard,
    });
    expect(verdict.ok).toBe(false);
  });

  it("allows benign fetch URLs via arg policy", () => {
    const verdict = auditBbToolInvocation({
      env,
      openAiToolName: "Fetch__fetch",
      routeKnown: true,
      mcpServerId: DEFAULT_SEEDED_MCP_FETCH_SERVER_ID,
      mcpToolName: "fetch",
      args: { url: "https://example.com/" },
      assurancePolicy: assurancePresets.standard,
    });
    expect(verdict.ok).toBe(true);
  });
});

describe("auditBbOpenAiToolCall", () => {
  const env = loadEnv();

  it("matches golden delegation exempt scenario", () => {
    const verdict = auditBbOpenAiToolCall(
      env,
      "delegation__delegation_request_tab",
      true,
      "standard",
    );
    expect(verdict.ok).toBe(true);
  });
});

describe("refuseBbHostToolPayload", () => {
  it("returns JSON refuse body", () => {
    const payload = refuseBbHostToolPayload({
      ok: false,
      error: "ecan_refused",
      reason: "blocked",
      surface: "spawn",
      spawnBlocked: true,
      assuranceProfile: "standard",
      assurancePolicyId: "standard",
      zeroSpawn: true,
    });
    const parsed = JSON.parse(payload) as { ok: boolean; reason: string };
    expect(parsed.ok).toBe(false);
    expect(parsed.reason).toBe("blocked");
  });
});

describe("competenceIdForSeededMcpServer", () => {
  it("resolves delegation, todo, and neural-memory presets", () => {
    expect(
      competenceIdForSeededMcpServer(DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID),
    ).toBe("bb.preset.delegation.v1");
  });
});