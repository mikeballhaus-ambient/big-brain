import type { ToolResultDigest } from "@big-brain/shared";
import { asBoolOk, strField } from "../shared.js";
import type { BbToolDigestModule } from "../types.js";

/** Digests for @modelcontextprotocol/server-sqlite style tools. */
export function createSqliteDigest(toolName: string): BbToolDigestModule {
  return {
    toolName,
    buildDigest(body) {
      const digest: ToolResultDigest & { ok: boolean } = {
        ok: asBoolOk(body),
        error: strField(body, "error"),
        path: strField(body, "path", "database"),
      };
      if (Array.isArray(body.rows)) {
        digest.entryCount = body.rows.length;
        digest.preview = `rows=${body.rows.length}`;
      } else if (Array.isArray(body)) {
        digest.entryCount = body.length;
        digest.preview = `rows=${body.length}`;
      } else if (typeof body.result === "string") {
        digest.preview = body.result.slice(0, 240);
      }
      return digest;
    },
    summarizeDigest(d) {
      if (typeof d.error === "string") return `${toolName} error=${d.error}`;
      if (typeof d.preview === "string") return `${toolName} ${d.preview}`;
      if (typeof d.entryCount === "number") {
        return `${toolName} rows=${d.entryCount}`;
      }
      return `${toolName} ok`;
    },
  };
}

export const SQLITE_DIGEST_TOOL_NAMES = [
  "read_query",
  "write_query",
  "list_tables",
  "describe_table",
  "create_table",
  "append_insight",
] as const;
