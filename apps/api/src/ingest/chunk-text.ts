/** Fixed-size character chunks with overlap (v1 — no semantic split). */
export function chunkText(
  text: string,
  maxChars: number,
  overlapChars: number,
): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    const end = Math.min(start + maxChars, normalized.length);
    const piece = normalized.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= normalized.length) break;
    const next = end - overlapChars;
    start = next > start ? next : end;
  }
  return chunks;
}