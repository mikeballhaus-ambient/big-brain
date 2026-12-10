import type { ToolResultDigest } from "@big-brain/shared";

export type BbDigestSummaryLine = string;

export type BbToolDigestModule<D extends ToolResultDigest = ToolResultDigest> = {
  readonly toolName: string;
  buildDigest: (body: Record<string, unknown>) => D;
  summarizeDigest: (digest: D) => BbDigestSummaryLine;
};

export type AnyBbToolDigestModule = {
  readonly toolName: string;
  buildDigest: (body: Record<string, unknown>) => ToolResultDigest;
  summarizeDigest: (digest: ToolResultDigest) => BbDigestSummaryLine;
};

export function asRegistryDigest(mod: AnyBbToolDigestModule): {
  buildDigest: (body: Record<string, unknown>) => ToolResultDigest;
  digestSummary: (digest: ToolResultDigest) => string;
} {
  return {
    buildDigest: (body) => mod.buildDigest(body),
    digestSummary: (digest) => mod.summarizeDigest(digest),
  };
}

export function eraseDigestModule<D extends ToolResultDigest>(
  mod: BbToolDigestModule<D>,
): AnyBbToolDigestModule {
  return {
    toolName: mod.toolName,
    buildDigest: (body) => mod.buildDigest(body),
    summarizeDigest: (digest) => mod.summarizeDigest(digest as D),
  };
}
