import { describe, expect, it } from "vitest";
import { resolveEpisodicSnapshotFromTurn } from "./owm-episodic-snapshot.js";

const MARKERS = `---TURN_MEMORY_START---
- User goal: Mark buy milk done
- Actions taken: Updated using Session_todos__todo_set_status
- Tools used: Session_todos__todo_set_status
---TURN_MEMORY_END---`;

describe("resolveEpisodicSnapshotFromTurn", () => {
  it("rejects in-band false tool claims when host had no tool activity", () => {
    const raw = `Here is how to update todos.\n\n${MARKERS}`;
    const resolved = resolveEpisodicSnapshotFromTurn(raw, {
      lastUser: "mark todos",
      assistantText: raw,
      toolActivity: [],
      ragHitCount: 0,
      p4BlockedCount: 0,
    });
    expect(resolved.provenance).toBe("orchestrator");
    expect(resolved.fromInBandCommit).toBe(false);
    expect(resolved.text).not.toMatch(/todo_set_status/);
    expect(resolved.text).toContain("no successful MCP calls");
  });
});