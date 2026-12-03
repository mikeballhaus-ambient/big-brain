import { describe, expect, it } from "vitest";
import { buildNcpESlices } from "./plane-manifest.js";

describe("buildNcpESlices", () => {
  it("reports gross and variable-slice ε over a shared floor", () => {
    const slices = buildNcpESlices({
      actualPromptTokens: 12_000,
      baselinePromptTokens: 20_000,
      sharedFloorPromptTokens: 10_000,
    });
    expect(slices.sharedFloorPromptTokens).toBe(10_000);
    expect(slices.variableSliceActualTokens).toBe(2_000);
    expect(slices.variableSliceBaselineTokens).toBe(10_000);
    expect(slices.grossEpsilon).toBeCloseTo(0.4, 5);
    expect(slices.variableSliceEpsilon).toBeCloseTo(0.8, 5);
  });

  it("returns null ε when baseline cannot beat actual", () => {
    const slices = buildNcpESlices({
      actualPromptTokens: 15_000,
      baselinePromptTokens: 14_000,
      sharedFloorPromptTokens: 10_000,
    });
    expect(slices.grossEpsilon).toBe(0);
    expect(slices.variableSliceEpsilon).toBe(0);
  });
});
