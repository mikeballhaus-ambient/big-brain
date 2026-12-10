import type { ToolResultDigest } from "@big-brain/shared";
import { formatDigestSummary } from "@big-brain/shared";
import { asBoolOk, strField } from "./shared.js";
import type { BbToolDigestModule } from "./types.js";

const GENERIC_DIGEST_STRING_MAX_INLINE = 120;

function genericJsonDigest(obj: Record<string, unknown>): ToolResultDigest {
  const digest: ToolResultDigest & {
    ok: boolean;
    keys?: string[];
    preview?: string;
    path?: string;
    url?: string;
    error?: string;
  } = {
    ok: asBoolOk(obj),
    keys: Object.keys(obj),
  };
  if (typeof obj.error === "string") digest.error = obj.error;
  const path = strField(obj, "path", "file_path", "relativePath");
  if (path) digest.path = path;
  const url = strField(obj, "url");
  if (url) digest.url = url;
  const previewParts: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (k === "ok" || k === "error" || k === "path" || k === "url") continue;
    if (typeof v === "string") {
      previewParts.push(
        v.length > GENERIC_DIGEST_STRING_MAX_INLINE
          ? `${k}=[len=${v.length}]`
          : `${k}=${v}`,
      );
    } else if (typeof v === "number" || typeof v === "boolean") {
      previewParts.push(`${k}=${v}`);
    } else if (Array.isArray(v)) previewParts.push(`${k}[${v.length}]`);
  }
  if (previewParts.length) digest.preview = previewParts.join("; ");
  return digest;
}

/** Named digest module using generic JSON shaping (still required per registerTool). */
export function createGenericDigestModule(
  toolName: string,
): BbToolDigestModule {
  return {
    toolName,
    buildDigest(body) {
      return genericJsonDigest(body);
    },
    summarizeDigest(digest) {
      return formatDigestSummary(toolName, digest);
    },
  };
}
