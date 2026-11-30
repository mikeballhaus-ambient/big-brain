import { z } from "zod";

/** One outbound HTTP header on API snapshot fetch (v1). */
export const ApiRequestHeaderSchema = z.object({
  name: z.string().trim().min(1).max(128),
  value: z.string().max(2000),
});
export type ApiRequestHeader = z.infer<typeof ApiRequestHeaderSchema>;

/** GET snapshot config for `kind: api` sources (v1). */
export const ApiSourceRequestSchema = z.object({
  url: z.string().url(),
  label: z.string().trim().min(1).max(200).optional(),
  /** Optional request headers (e.g. `Authorization`, `X-API-Key`). */
  headers: z.array(ApiRequestHeaderSchema).max(20).default([]),
  /** @deprecated Use `headers` with name `Authorization`. */
  authorization: z.string().max(800).optional(),
  maxPages: z.number().int().min(1).max(20).default(1),
  pageQueryParam: z.string().trim().min(1).max(32).default("page"),
  limitQueryParam: z.string().trim().min(1).max(32).default("limit"),
  pageSize: z.number().int().min(1).max(500).default(100),
});
export type ApiSourceRequest = z.infer<typeof ApiSourceRequestSchema>;

export const ApiSnapshotConfigSchema = ApiSourceRequestSchema.omit({
  label: true,
});
export type ApiSnapshotConfig = z.infer<typeof ApiSnapshotConfigSchema>;

export const ApiPreviewResponseSchema = z.object({
  url: z.string().url(),
  finalUrl: z.string().url(),
  charCount: z.number().int().nonnegative(),
  sample: z.string(),
  pagesFetched: z.number().int().positive(),
  recordCount: z.number().int().nonnegative().optional(),
});
export type ApiPreviewResponse = z.infer<typeof ApiPreviewResponseSchema>;