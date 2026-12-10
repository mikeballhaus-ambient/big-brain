import type { ToolResultDigest } from "@big-brain/shared";
import {
  asBoolOk,
  digestSummaryLead,
  entriesFromDirText,
  strField,
  textFromToolBody,
} from "./shared.js";

export type McpFsEntry = { path?: string; type?: string; size?: number };

function mapEntries(body: Record<string, unknown>): McpFsEntry[] | undefined {
  if (!Array.isArray(body.entries)) return undefined;
  return body.entries.map((e) => {
    if (!e || typeof e !== "object") return { path: String(e) };
    const row = e as Record<string, unknown>;
    const entry: McpFsEntry = {
      path: typeof row.path === "string" ? row.path : undefined,
      type: typeof row.type === "string" ? row.type : undefined,
    };
    if (typeof row.size === "number" && Number.isFinite(row.size)) {
      entry.size = row.size;
    }
    return entry;
  });
}

export function buildMcpFsDigest(
  body: Record<string, unknown>,
): ToolResultDigest & { ok: boolean } {
  const digest: ToolResultDigest & { ok: boolean } = {
    ok: asBoolOk(body),
    path: strField(body, "path", "file_path", "requested"),
    cwd: strField(body, "cwd"),
    error: strField(body, "error"),
  };
  const mapped = mapEntries(body);
  if (mapped) {
    digest.entries = mapped;
    digest.entryCount = mapped.length;
    if (typeof body.hasMore === "boolean") digest.hasMore = body.hasMore;
    if (typeof body.total === "number") digest.total = body.total;
  } else {
    const text = textFromToolBody(body);
    if (text) {
      const entries = entriesFromDirText(text);
      if (entries.length) {
        digest.entries = entries;
        digest.entryCount = entries.length;
      }
    }
  }
  const content =
    typeof body.content === "string" ? body.content : textFromToolBody(body);
  if (content !== undefined) digest.contentPreview = content;
  return digest;
}

export function summarizeMcpFsDigest(
  toolName: string,
  d: ToolResultDigest,
): string {
  if (typeof d.error === "string") return `${toolName} error=${d.error}`;
  if (Array.isArray(d.entries)) {
    const paths = d.entries
      .map((e) => {
        if (!e || typeof e !== "object") return "";
        const p = (e as McpFsEntry).path;
        return typeof p === "string"
          ? p.split(/[/\\]/).pop() || p
          : "";
      })
      .filter(Boolean);
    const pathList = paths.length ? ` [${paths.join(",")}]` : "";
    const n = typeof d.entryCount === "number" ? d.entryCount : paths.length;
    return `${toolName} dir ${d.path ?? ""}${pathList} n=${n}${d.hasMore ? " hasMore" : ""}`.trim();
  }
  if (typeof d.contentPreview === "string") {
    const lead = digestSummaryLead(
      toolName,
      typeof d.path === "string" ? d.path : undefined,
    );
    const len = d.contentPreview.length;
    return `${lead} offloaded len=${len}`;
  }
  return digestSummaryLead(
    toolName,
    typeof d.path === "string" ? d.path : undefined,
  );
}

export function mcpFsDigestModule(toolName: string) {
  return {
    toolName,
    buildDigest: (body: Record<string, unknown>) => buildMcpFsDigest(body),
    summarizeDigest: (digest: ToolResultDigest) =>
      summarizeMcpFsDigest(toolName, digest),
  };
}
