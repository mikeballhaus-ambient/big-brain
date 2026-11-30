/** Parse OpenAI-style POST /v1/embeddings JSON (vLLM, LiteLLM, etc.). */
export function parseOpenAiEmbeddingsResponse(json: unknown): number[][] {
  if (!json || typeof json !== "object") {
    throw new Error("LLM embeddings: response is not JSON object");
  }
  const o = json as Record<string, unknown>;
  if ("error" in o) {
    const err = o.error;
    const msg =
      typeof err === "object" &&
      err !== null &&
      "message" in err &&
      typeof (err as { message: unknown }).message === "string"
        ? (err as { message: string }).message
        : JSON.stringify(err).slice(0, 240);
    throw new Error(`LLM embeddings error: ${msg}`);
  }
  const data = o.data;
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(
      "LLM embeddings: response has no data[] — the chat vLLM container likely does not load the embed model. Use RAG_EMBED_LOCAL=1 or re-ingest after local embed is enabled.",
    );
  }
  return [...data]
    .sort(
      (a, b) =>
        Number((a as { index?: number }).index ?? 0) -
        Number((b as { index?: number }).index ?? 0),
    )
    .map((row, i) => {
      if (!row || typeof row !== "object") {
        throw new Error(`LLM embeddings: data[${i}] is not an object`);
      }
      const emb = (row as { embedding?: unknown }).embedding;
      if (!Array.isArray(emb) || emb.length === 0) {
        throw new Error(`LLM embeddings: data[${i}] missing embedding array`);
      }
      return emb as number[];
    });
}