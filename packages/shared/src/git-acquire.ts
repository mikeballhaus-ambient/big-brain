import { z } from "zod";
import { ApiRequestHeaderSchema } from "./api-acquire.js";

/** GitHub repo text snapshot (v1 — archive zip). */
export const GitSourceRequestSchema = z.object({
  /** `https://github.com/owner/repo` */
  url: z.string().url(),
  label: z.string().trim().min(1).max(200).optional(),
  /** Branch name or `refs/heads/…` / `refs/tags/…` */
  ref: z.string().trim().min(1).max(200).default("main"),
  /** Only include paths under this prefix (e.g. `docs/`). */
  pathPrefix: z.string().max(500).optional(),
  maxFiles: z.number().int().min(1).max(500).default(200),
  headers: z.array(ApiRequestHeaderSchema).max(20).default([]),
  /** @deprecated Use `headers` with name `Authorization`. */
  authorization: z.string().max(800).optional(),
});
export type GitSourceRequest = z.infer<typeof GitSourceRequestSchema>;

export const GitPreviewResponseSchema = z.object({
  url: z.string().url(),
  finalUrl: z.string().url(),
  charCount: z.number().int().nonnegative(),
  sample: z.string(),
  fileCount: z.number().int().nonnegative(),
  ref: z.string(),
  repoLabel: z.string().optional(),
});
export type GitPreviewResponse = z.infer<typeof GitPreviewResponseSchema>;