import type { Env } from "../env.js";

type CollectionSummary = { id: string; name: string };

type QueryResponse = {
  ids: string[][];
  documents: (string | null)[][];
  metadatas: (Record<string, string | number> | null)[][];
  distances: number[][];
};

function chromaBase(env: Env): string {
  return env.CHROMA_URL.replace(/\/$/, "");
}

let collectionCache: { at: number; byName: Map<string, string> } | null = null;

export function invalidateChromaCollectionCache(): void {
  collectionCache = null;
}

async function collectionIdByName(
  env: Env,
  name: string,
): Promise<string | undefined> {
  const now = Date.now();
  if (!collectionCache || now - collectionCache.at > 30_000) {
    const res = await fetch(`${chromaBase(env)}/api/v1/collections`);
    if (!res.ok) {
      throw new Error(`Chroma list failed (${res.status})`);
    }
    const list = (await res.json()) as CollectionSummary[];
    const byName = new Map(list.map((c) => [c.name, c.id]));
    collectionCache = { at: now, byName };
  }
  return collectionCache.byName.get(name);
}

export type ChromaQueryHit = {
  id: string;
  document: string;
  metadata: Record<string, string | number>;
  distance: number;
};

export async function queryCollection(
  env: Env,
  collectionName: string,
  queryEmbedding: number[],
  nResults: number,
): Promise<ChromaQueryHit[]> {
  const collectionId = await collectionIdByName(env, collectionName);
  if (!collectionId) return [];

  const res = await fetch(
    `${chromaBase(env)}/api/v1/collections/${collectionId}/query`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query_embeddings: [queryEmbedding],
        n_results: nResults,
        include: ["documents", "metadatas", "distances"],
      }),
    },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `Chroma query failed (${res.status}): ${detail.slice(0, 200)}`,
    );
  }
  const json = (await res.json()) as QueryResponse;
  const ids = json.ids[0] ?? [];
  const documents = json.documents[0] ?? [];
  const metadatas = json.metadatas[0] ?? [];
  const distances = json.distances[0] ?? [];

  const hits: ChromaQueryHit[] = [];
  for (let i = 0; i < ids.length; i++) {
    const doc = documents[i];
    if (!doc) continue;
    hits.push({
      id: ids[i]!,
      document: doc,
      metadata: (metadatas[i] ?? {}) as Record<string, string | number>,
      distance: distances[i] ?? 1,
    });
  }
  return hits;
}