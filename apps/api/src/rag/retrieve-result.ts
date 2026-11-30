import type { RagHit } from "@big-brain/shared";

export type RagRetrieveResult = {
  hits: RagHit[];
  errors: string[];
};