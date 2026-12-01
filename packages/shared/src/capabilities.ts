import { z } from "zod";

export const CapabilitiesSchema = z.object({
  personality: z.object({
    /** LoRA train/install — requires NVIDIA GPU + orchestration; does not gate the Personality page */
    available: z.boolean(),
    /** When `available` is false — hint for train/install only */
    unavailableMessage: z.string().optional(),
  }),
  ecan: z.object({
    referenceEnabled: z.boolean(),
    labApiEnabled: z.boolean(),
    ncpBenchmarkMode: z.boolean(),
    /** Show ECAN lab in navigation when true */
    visible: z.boolean(),
    unavailableMessage: z.string().optional(),
  }),
});
export type Capabilities = z.infer<typeof CapabilitiesSchema>;