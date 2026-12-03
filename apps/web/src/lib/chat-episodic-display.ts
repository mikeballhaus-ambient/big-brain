import type { OwmCommitSummary, PlaneManifest, SplitEpisodicResult } from "@big-brain/shared";

export type EpisodicDisplay = {
  text: string;
  inBand?: boolean;
};

export function episodicDisplayFromMessage(input: {
  content: string;
  planeManifest?: PlaneManifest;
  episodicSnapshotText?: string;
  episodicInBand?: boolean;
}): EpisodicDisplay | null {
  const fromOwm = input.planeManifest?.owmCommit?.episodicSnapshotText?.trim();
  if (fromOwm) {
    return {
      text: fromOwm,
      inBand: input.planeManifest?.owmCommit?.episodicInBand,
    };
  }
  const fromStored = input.episodicSnapshotText?.trim();
  if (fromStored) {
    return { text: fromStored, inBand: input.episodicInBand };
  }
  return null;
}

/** When SSE manifest lacks episodic text but the raw turn had in-band memory. */
export function enrichManifestWithEpisodicSplit(
  manifest: PlaneManifest | undefined,
  split: SplitEpisodicResult,
): PlaneManifest | undefined {
  if (!manifest || !split.episodicSnapshot?.trim()) return manifest;
  const owm = manifest.owmCommit;
  if (owm?.episodicSnapshotText?.trim()) return manifest;
  const nextCommit: OwmCommitSummary = {
    committed: owm?.committed ?? true,
    turnIndex: owm?.turnIndex,
    blockReason: owm?.blockReason,
    todoCount: owm?.todoCount ?? 0,
    ledgerEventsThisTurn: owm?.ledgerEventsThisTurn ?? 0,
    openTodoIds: owm?.openTodoIds,
    episodicSnapshotStored: true,
    episodicSnapshotText: split.episodicSnapshot,
    episodicInBand: split.foundInBand,
    episodicProjection: owm?.episodicProjection,
  };
  return { ...manifest, owmCommit: nextCommit };
}

export function episodicFieldsFromSplit(split: SplitEpisodicResult): {
  episodicSnapshotText?: string;
  episodicInBand?: boolean;
} {
  const text = split.episodicSnapshot?.trim();
  if (!text) return {};
  return {
    episodicSnapshotText: text,
    episodicInBand: split.foundInBand,
  };
}