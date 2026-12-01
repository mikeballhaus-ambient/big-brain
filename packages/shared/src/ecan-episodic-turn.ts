/** Delimiters the model appends after the user-visible answer (parsed by host; stripped from UI). */
export const TURN_MEMORY_BLOCK_BEGIN = "\n---TURN_MEMORY_START---\n";
export const TURN_MEMORY_BLOCK_END = "\n---TURN_MEMORY_END---\n";

/** Legacy markers (still accepted when parsing older replies). */
const LEGACY_EPISODIC_BEGIN = "\n---ECAN_EPISODIC---\n";
const LEGACY_EPISODIC_END = "\n---END_ECAN_EPISODIC---\n";

/** @deprecated Use TURN_MEMORY_BLOCK_BEGIN — same value. */
export const ECAN_EPISODIC_BEGIN = TURN_MEMORY_BLOCK_BEGIN;
/** @deprecated Use TURN_MEMORY_BLOCK_END — same value. */
export const ECAN_EPISODIC_END = TURN_MEMORY_BLOCK_END;

/** In-band turn-memory bullets (inside markers). */
export const ECAN_EPISODIC_SNAPSHOT_MAX_CHARS = 1200;
/** When no in-band block, store full public assistant reply on checkpoint. */
export const OWM_EPISODIC_FULL_ASSISTANT_MAX_CHARS = 6000;

function beginMarkers(): string[] {
  return [TURN_MEMORY_BLOCK_BEGIN, LEGACY_EPISODIC_BEGIN];
}

function endMarkersFor(begin: string): string {
  if (begin === LEGACY_EPISODIC_BEGIN) return LEGACY_EPISODIC_END;
  return TURN_MEMORY_BLOCK_END;
}

function findBeginIndex(full: string): { index: number; marker: string } | null {
  let best: { index: number; marker: string } | null = null;
  for (const marker of beginMarkers()) {
    const index = full.indexOf(marker);
    if (index < 0) continue;
    if (!best || index < best.index) best = { index, marker: marker };
  }
  return best;
}

export function formatEcanEpisodicTurnInstruction(): string {
  const start = TURN_MEMORY_BLOCK_BEGIN.trim();
  const end = TURN_MEMORY_BLOCK_END.trim();
  return (
    "--- Turn memory (required on every reply) ---\n" +
    "This chat may not include the full conversation history on your next turn. " +
    "After your normal answer to the user, add a short bullet summary wrapped in the marker lines below so the app can remember this turn later.\n\n" +
    "Order:\n" +
    "1) Your complete reply to the user first.\n" +
    "2) Then the memory block using these exact lines (copy them verbatim):\n\n" +
    `${start}\n` +
    "- 3–6 bullets: what the user wanted, what you did, any mistake you corrected, open questions\n" +
    `${end}\n\n` +
    "Rules: only facts from this turn; the app hides the memory block from the user but you must still include it; " +
    `keep the bullets under ${ECAN_EPISODIC_SNAPSHOT_MAX_CHARS} characters inside the markers.`
  );
}

function clip(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

/** Prefix safe to show while streaming (hold back partial begin marker). */
export function publicAssistantPrefixWhileStreaming(full: string): string {
  const found = findBeginIndex(full);
  if (found) return full.slice(0, found.index).replace(/\s+$/, "");

  const markers = beginMarkers();
  let hold = 0;
  for (const marker of markers) {
    for (let len = 1; len < marker.length && len <= full.length; len++) {
      const suffix = full.slice(-len);
      if (marker.startsWith(suffix)) {
        hold = Math.max(hold, len);
      }
    }
  }
  return hold > 0 ? full.slice(0, full.length - hold) : full;
}

export type SplitEpisodicResult = {
  publicText: string;
  episodicSnapshot?: string;
  foundInBand: boolean;
};

export function splitAssistantEpisodicSnapshot(full: string): SplitEpisodicResult {
  const found = findBeginIndex(full);
  if (!found) {
    return { publicText: full.trim(), foundInBand: false };
  }
  const { index: begin, marker } = found;
  const afterBegin = begin + marker.length;
  const endMarker = endMarkersFor(marker);
  const endIdx = full.indexOf(endMarker, afterBegin);
  const rawSnap =
    endIdx >= 0 ? full.slice(afterBegin, endIdx) : full.slice(afterBegin);
  const episodicSnapshot = clip(rawSnap, ECAN_EPISODIC_SNAPSHOT_MAX_CHARS);
  const publicText = full.slice(0, begin).replace(/\s+$/, "");
  return {
    publicText,
    episodicSnapshot: episodicSnapshot || undefined,
    foundInBand: Boolean(episodicSnapshot?.trim()),
  };
}