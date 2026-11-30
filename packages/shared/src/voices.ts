import { z } from "zod";

export const VoiceAdapterStatusSchema = z.enum([
  "draft",
  "ready_to_train",
  "training",
  "trained",
  "installing",
  "ready",
  "failed",
]);
export type VoiceAdapterStatus = z.infer<typeof VoiceAdapterStatusSchema>;

export const VoiceAdapterSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(80),
  status: VoiceAdapterStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  errorMessage: z.string().optional(),
  /** Relative to DATA_DIR */
  bundleRelPath: z.string(),
  adapterRelPath: z.string(),
  mergedRelPath: z.string(),
  exampleCount: z.number().int().nonnegative().default(0),
  /** Lines in exports/ (before Prepare merges into bundle) */
  exportLineCount: z.number().int().nonnegative().default(0),
  /** User-authored brief for this voice (dataset copilot input) */
  description: z.string().max(8000).optional(),
  /** Captured at Prepare — applied to agent when this voice is selected */
  systemPromptSnapshot: z.string().optional(),
});
export type VoiceAdapter = z.infer<typeof VoiceAdapterSchema>;

export const VoiceRegistrySchema = z.object({
  activeVoiceId: z.string().uuid().nullable().default(null),
  voices: z.array(VoiceAdapterSchema).default([]),
});
export type VoiceRegistry = z.infer<typeof VoiceRegistrySchema>;

export const CreateVoiceRequestSchema = z.object({
  name: z.string().min(1).max(80),
});
export type CreateVoiceRequest = z.infer<typeof CreateVoiceRequestSchema>;

export const PatchVoiceRequestSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(8000).optional(),
});
export type PatchVoiceRequest = z.infer<typeof PatchVoiceRequestSchema>;

export const VoiceImproveDescriptionRequestSchema = z.object({
  description: z.string().min(1).max(8000),
});
export type VoiceImproveDescriptionRequest = z.infer<
  typeof VoiceImproveDescriptionRequestSchema
>;

export const VoiceImproveDescriptionResponseSchema = z.object({
  description: z.string(),
});
export type VoiceImproveDescriptionResponse = z.infer<
  typeof VoiceImproveDescriptionResponseSchema
>;

export const VoiceGenerateDatasetRequestSchema = z.object({
  description: z.string().min(1).max(8000),
});
export type VoiceGenerateDatasetRequest = z.infer<
  typeof VoiceGenerateDatasetRequestSchema
>;

export const VoiceExamplesResponseSchema = z.object({
  /** Merged view of all JSONL rows in this voice's exports/ (editable). */
  jsonl: z.string(),
  lineCount: z.number().int().nonnegative(),
  /** After Prepare — includes global seed + exports; read-only hint for UI. */
  bundleJsonl: z.string(),
  bundleLineCount: z.number().int().nonnegative(),
});
export type VoiceExamplesResponse = z.infer<typeof VoiceExamplesResponseSchema>;

export const VoiceExamplesPutRequestSchema = z.object({
  jsonl: z.string().max(10_000_000),
});
export type VoiceExamplesPutRequest = z.infer<typeof VoiceExamplesPutRequestSchema>;

export function voiceDataPaths(voiceId: string) {
  const base = `training/voices/${voiceId}`;
  return {
    exportsDir: `${base}/exports`,
    bundleRelPath: `${base}/bundle.jsonl`,
    adapterRelPath: `models/voices/${voiceId}/adapter`,
    mergedRelPath: `models/voices/${voiceId}/merged`,
  };
}