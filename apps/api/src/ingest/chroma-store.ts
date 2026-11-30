import type { Env } from "../env.js";
import { invalidateChromaCollectionCache } from "./chroma-query.js";

export type ChunkRecord = {
  id: string;
  text: string;
  metadata: Record<string, string | number>;
};

type CollectionSummary = { id: string; name: string };

function chromaBase(env: Env): string {
  return env.CHROMA_URL.replace(/\/$/, "");
}

function embeddingDimensionMismatch(detail: string): boolean {
  return /dimensionality|dimension \d+ does not match/i.test(detail);
}

async function addEmbeddingsToCollection(
  base: string,
  collectionId: string,
  body: Record<string, unknown>,
): Promise<void> {
  const addRes = await fetch(`${base}/api/v1/collections/${collectionId}/add`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!addRes.ok) {
    const detail = await addRes.text().catch(() => "");
    throw new Error(
      `Chroma add failed (${addRes.status}): ${detail.slice(0, 300)}`,
    );
  }
}

async function getOrCreateCollectionId(
  base: string,
  name: string,
): Promise<string> {
  const listRes = await fetch(`${base}/api/v1/collections`);
  if (!listRes.ok) {
    throw new Error(`Chroma list collections failed (${listRes.status})`);
  }
  const list = (await listRes.json()) as CollectionSummary[];
  const hit = list.find((c) => c.name === name);
  if (hit) return hit.id;

  const createRes = await fetch(`${base}/api/v1/collections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      metadata: { "hnsw:space": "cosine" },
    }),
  });
  if (!createRes.ok) {
    const detail = await createRes.text().catch(() => "");
    throw new Error(
      `Chroma create collection failed (${createRes.status}): ${detail.slice(0, 200)}`,
    );
  }
  const created = (await createRes.json()) as CollectionSummary;
  return created.id;
}

export async function upsertChunks(
  env: Env,
  collectionName: string,
  chunks: ChunkRecord[],
  embeddings?: number[][],
): Promise<void> {
  if (chunks.length === 0) return;
  const base = chromaBase(env);
  const collectionId = await getOrCreateCollectionId(base, collectionName);

  const body: Record<string, unknown> = {
    ids: chunks.map((c) => c.id),
    documents: chunks.map((c) => c.text),
    metadatas: chunks.map((c) => c.metadata),
  };
  if (embeddings?.length === chunks.length) {
    body.embeddings = embeddings;
  }

  try {
    await addEmbeddingsToCollection(base, collectionId, body);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const dim = embeddings?.[0]?.length;
    if (
      embeddings?.length === chunks.length &&
      dim !== undefined &&
      embeddingDimensionMismatch(message)
    ) {
      await deleteChromaCollection(env, collectionName);
      invalidateChromaCollectionCache();
      const newId = await getOrCreateCollectionId(base, collectionName);
      await addEmbeddingsToCollection(base, newId, body);
      return;
    }
    throw err;
  }
}

/** Remove all vectors whose metadata `sourceId` matches (after per-source delete). */
export async function deleteChunksBySourceId(
  env: Env,
  collectionName: string,
  sourceId: string,
): Promise<void> {
  const base = chromaBase(env);
  const listRes = await fetch(`${base}/api/v1/collections`);
  if (!listRes.ok) {
    throw new Error(`Chroma list collections failed (${listRes.status})`);
  }
  const list = (await listRes.json()) as CollectionSummary[];
  const hit = list.find((c) => c.name === collectionName);
  if (!hit) return;

  const delRes = await fetch(`${base}/api/v1/collections/${hit.id}/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      where: { sourceId },
    }),
  });
  if (!delRes.ok) {
    const detail = await delRes.text().catch(() => "");
    throw new Error(
      `Chroma delete by source failed (${delRes.status}): ${detail.slice(0, 300)}`,
    );
  }
}

export async function deleteChromaCollection(
  env: Env,
  collectionName: string,
): Promise<void> {
  const base = chromaBase(env);
  const listRes = await fetch(`${base}/api/v1/collections`);
  if (!listRes.ok) {
    throw new Error(`Chroma list collections failed (${listRes.status})`);
  }
  const list = (await listRes.json()) as CollectionSummary[];
  const hit = list.find((c) => c.name === collectionName);
  if (!hit) return;

  const delRes = await fetch(
    `${base}/api/v1/collections/${encodeURIComponent(hit.name)}`,
    { method: "DELETE" },
  );
  if (!delRes.ok && delRes.status !== 404) {
    const detail = await delRes.text().catch(() => "");
    throw new Error(
      `Chroma delete collection failed (${delRes.status}): ${detail.slice(0, 200)}`,
    );
  }
  invalidateChromaCollectionCache();
}