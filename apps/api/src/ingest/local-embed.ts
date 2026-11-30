import { pipeline } from "chromadb-default-embed";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let embedder: any = null;

/** CPU MiniLM fallback when vLLM has no `/embeddings`. */
export async function embedTextsLocal(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  if (!embedder) {
    embedder = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
  }
  const vectors: number[][] = [];
  for (const text of texts) {
    const output = await embedder(text, { pooling: "mean", normalize: true });
    const data = output.data as Float32Array | number[];
    vectors.push(Array.from(data));
  }
  return vectors;
}