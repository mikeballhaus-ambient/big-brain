import {
  IngestChunkingSchema,
  type IngestChunking,
} from "@big-brain/shared";

export function resolveChunking(partial?: Partial<IngestChunking>): IngestChunking {
  return IngestChunkingSchema.parse({
    strategy: "paragraph",
    maxChars: 1200,
    overlapChars: 150,
    ...partial,
  });
}