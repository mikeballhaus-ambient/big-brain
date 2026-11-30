import { z } from "zod";
import { ApiRequestHeaderSchema } from "./api-acquire.js";

/** RSS / Atom feed snapshot (v1). */
export const FeedSourceRequestSchema = z.object({
  url: z.string().url(),
  label: z.string().trim().min(1).max(200).optional(),
  maxEntries: z.number().int().min(1).max(100).default(50),
  headers: z.array(ApiRequestHeaderSchema).max(20).default([]),
  /** @deprecated Use `headers` with name `Authorization`. */
  authorization: z.string().max(800).optional(),
});
export type FeedSourceRequest = z.infer<typeof FeedSourceRequestSchema>;

export const FeedPreviewResponseSchema = z.object({
  url: z.string().url(),
  finalUrl: z.string().url(),
  charCount: z.number().int().nonnegative(),
  sample: z.string(),
  entryCount: z.number().int().nonnegative(),
  feedTitle: z.string().optional(),
  feedFormat: z.enum(["rss", "atom", "unknown"]).optional(),
});
export type FeedPreviewResponse = z.infer<typeof FeedPreviewResponseSchema>;