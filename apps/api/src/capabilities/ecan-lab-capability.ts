import type { Env } from "../env.js";
import { getEcanEffectiveConfig } from "../ecan/ecan-effective.js";
import { isEcanLabApiEnabled } from "../ecan/ecan-lab-store.js";

export type EcanLabCapability = {
  /** ECAN reference path active (env or lab). */
  referenceEnabled: boolean;
  /** `PATCH /api/v1/ecan/lab` allowed (`BB_ECAN_LAB=1`). */
  labApiEnabled: boolean;
  /** NCP benchmark arms accepted on chat. */
  ncpBenchmarkMode: boolean;
  /** When false, sidebar may hide ECAN lab entirely. */
  visible: boolean;
  unavailableMessage?: string;
};

export function getEcanLabCapability(env: Env): EcanLabCapability {
  const effective = getEcanEffectiveConfig(env);
  const labApiEnabled = isEcanLabApiEnabled(env);
  const referenceEnabled = effective.ecanReference;
  const visible = referenceEnabled || labApiEnabled;
  return {
    referenceEnabled,
    labApiEnabled,
    ncpBenchmarkMode: effective.ncpBenchmarkMode,
    visible,
    unavailableMessage:
      !labApiEnabled && referenceEnabled
        ? "Lab overrides are off (BB_ECAN_LAB=0). Env flags only."
        : !visible
          ? "ECAN is off. Set BB_ECAN_REFERENCE=1 or enable via lab when available."
          : undefined,
  };
}