import type { Source } from "@big-brain/shared";

function sourceRank(s: Source): number {
  if (s.ingestState === "done") return 3;
  if (s.extractStatus === "ready") return 2;
  if (s.extractStatus === "processing") return 1;
  return 0;
}

/** One row per label — prefer indexed, then ready, then newest. */
export function dedupeSourcesByLabel(sources: Source[]): Source[] {
  const byLabel = new Map<string, Source>();
  for (const s of sources) {
    const key = s.label.trim() || s.id;
    const cur = byLabel.get(key);
    if (!cur) {
      byLabel.set(key, s);
      continue;
    }
    const rNew = sourceRank(s);
    const rCur = sourceRank(cur);
    if (rNew > rCur) {
      byLabel.set(key, s);
      continue;
    }
    if (rNew === rCur && s.updatedAt > cur.updatedAt) {
      byLabel.set(key, s);
    }
  }
  return [...byLabel.values()];
}

export function duplicateSourceCount(sources: Source[]): number {
  const byLabel = new Map<string, number>();
  for (const s of sources) {
    const key = s.label.trim() || s.id;
    byLabel.set(key, (byLabel.get(key) ?? 0) + 1);
  }
  let extra = 0;
  for (const n of byLabel.values()) {
    if (n > 1) extra += n - 1;
  }
  return extra;
}