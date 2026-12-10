import { describe, expect, it, vi } from "vitest";

vi.mock("../session-delegation-store.js", () => ({
  getActiveChildDelegation: (childSessionId: string) => {
    if (childSessionId === "11111111-1111-4111-8111-111111111111") {
      return {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        parentSessionId: "00000000-0000-4000-8000-000000000001",
        childSessionId,
        status: "active",
      };
    }
    return undefined;
  },
}));

import {
  bbDelegateAgentScope,
  bbOwmSyncMapKey,
  resolveBbOwmContext,
} from "./bb-owm-session-scope.js";

describe("resolveBbOwmContext", () => {
  it("uses companion scope for parent tabs", () => {
    const ctx = resolveBbOwmContext("00000000-0000-4000-8000-000000000001");
    expect(ctx.owmSessionId).toBe("00000000-0000-4000-8000-000000000001");
    expect(ctx.agentScope).toBe("companion");
  });

  it("maps child delegation tabs to parent session + delegate scope", () => {
    const child = "11111111-1111-4111-8111-111111111111";
    const ctx = resolveBbOwmContext(child);
    expect(ctx.owmSessionId).toBe("00000000-0000-4000-8000-000000000001");
    expect(ctx.agentScope).toBe(
      bbDelegateAgentScope("dddddddd-dddd-4ddd-8ddd-dddddddddddd"),
    );
    expect(ctx.chatTabSessionId).toBe(child);
  });

  it("builds sync map keys per session+scope", () => {
    expect(bbOwmSyncMapKey("s1", "companion")).toBe("s1::companion");
  });
});
