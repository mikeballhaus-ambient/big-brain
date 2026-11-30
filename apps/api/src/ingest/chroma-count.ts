function parseChromaCountPayload(payload: unknown): number {
  if (typeof payload === "number" && Number.isFinite(payload)) return payload;
  if (
    payload &&
    typeof payload === "object" &&
    "count" in payload &&
    typeof (payload as { count: unknown }).count === "number"
  ) {
    return (payload as { count: number }).count;
  }
  return 0;
}

/** Chroma 0.5 v1: `GET /api/v1/collections/{id}/count` returns total vectors. */
export async function fetchCollectionCount(
  base: string,
  collectionId: string,
  where?: Record<string, string>,
): Promise<number> {
  if (!where || Object.keys(where).length === 0) {
    const countRes = await fetch(
      `${base}/api/v1/collections/${collectionId}/count`,
      { method: "GET" },
    );
    if (countRes.ok) {
      const payload = await countRes.json();
      return parseChromaCountPayload(payload);
    }
    return 0;
  }

  const getRes = await fetch(
    `${base}/api/v1/collections/${collectionId}/get`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        where,
        include: [],
      }),
    },
  );
  if (!getRes.ok) return 0;
  const body = (await getRes.json()) as { ids?: string[] };
  return Array.isArray(body.ids) ? body.ids.length : 0;
}