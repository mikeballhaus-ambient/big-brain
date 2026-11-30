import type { Env } from "../env.js";
import { fetchCollectionCount } from "./chroma-count.js";

type CollectionSummary = { id: string; name: string };

function chromaBase(env: Env): string {
  return env.CHROMA_URL.replace(/\/$/, "");
}

async function resolveCollectionId(
  env: Env,
  collectionName: string,
): Promise<string | null> {
  const base = chromaBase(env);
  let listRes: Response;
  try {
    listRes = await fetch(`${base}/api/v1/collections`);
  } catch {
    return null;
  }
  if (!listRes.ok) return null;
  const list = (await listRes.json()) as CollectionSummary[];
  const hit = list.find((c) => c.name === collectionName);
  return hit?.id ?? null;
}

/** Total vectors in a collection (ground truth for dataset `chunkCount` after ingest). */
export async function countChunksInCollection(
  env: Env,
  collectionName: string,
): Promise<number> {
  const collectionId = await resolveCollectionId(env, collectionName);
  if (!collectionId) return 0;
  return fetchCollectionCount(chromaBase(env), collectionId);
}

/** Chunk count in Chroma for a source (`metadata.sourceId`). */
export async function countChunksForSource(
  env: Env,
  collectionName: string,
  sourceId: string,
): Promise<number> {
  const collectionId = await resolveCollectionId(env, collectionName);
  if (!collectionId) return 0;
  const base = chromaBase(env);

  return fetchCollectionCount(base, collectionId, { sourceId });
}

/** True when the vector store still has at least one chunk for this source. */
export async function chromaHasChunksForSource(
  env: Env,
  collectionName: string,
  sourceId: string,
): Promise<boolean> {
  const n = await countChunksForSource(env, collectionName, sourceId);
  return n > 0;
}