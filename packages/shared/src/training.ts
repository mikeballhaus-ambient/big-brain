import { z } from "zod";

export const VoiceTrainingModeSchema = z.enum(["off", "adapter", "merged"]);
export type VoiceTrainingMode = z.infer<typeof VoiceTrainingModeSchema>;

export const VoiceTrainingConfigSchema = z.object({
  mode: VoiceTrainingModeSchema.default("off"),
  activeVoiceId: z.string().uuid().nullable().default(null),
  adapterRelPath: z.string().default("models/lora-companion-voice"),
  mergedRelPath: z.string().default("models/companion-voice-merged"),
  trainBaseModel: z.string().default("Qwen/Qwen3-4B-Instruct-2507"),
  /** Companion instructions before a trained voice overwrote them — restored on use-default. */
  companionBaseSystemPrompt: z.string().optional(),
});
export type VoiceTrainingConfig = z.infer<typeof VoiceTrainingConfigSchema>;

export const VoiceTrainingStatusSchema = z.object({
  config: VoiceTrainingConfigSchema,
  seedExampleCount: z.number().int().nonnegative(),
  mergedExampleCount: z.number().int().nonnegative(),
  mergedJsonlPath: z.string(),
  adapterPresent: z.boolean(),
  mergedPresent: z.boolean(),
  companionUsesVoicePrompt: z.boolean(),
  nextSteps: z.array(z.string()),
});
export type VoiceTrainingStatus = z.infer<typeof VoiceTrainingStatusSchema>;

export const VoiceTrainingConfigPatchSchema = z.object({
  mode: VoiceTrainingModeSchema.optional(),
  activeVoiceId: z.string().uuid().nullable().optional(),
  adapterRelPath: z.string().min(1).optional(),
  mergedRelPath: z.string().min(1).optional(),
  companionBaseSystemPrompt: z.string().optional(),
});
export type VoiceTrainingConfigPatch = z.infer<typeof VoiceTrainingConfigPatchSchema>;