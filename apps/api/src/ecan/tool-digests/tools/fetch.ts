import type { ToolResultDigest } from "@big-brain/shared";
import { asBoolOk, digestSummaryLead, strField, textFromToolBody } from "../shared.js";
import type { BbToolDigestModule } from "../types.js";

export const fetchDigest: BbToolDigestModule = {
  toolName: "fetch",
  buildDigest(body) {
    const digest: ToolResultDigest & { ok: boolean } = {
      ok: asBoolOk(body),
      url: strField(body, "url"),
      error: strField(body, "error"),
    };
    const content = textFromToolBody(body);
    if (content !== undefined) digest.contentPreview = content;
    return digest;
  },
  summarizeDigest(d) {
    if (typeof d.error === "string") return `fetch error=${d.error}`;
    const url = typeof d.url === "string" ? d.url : undefined;
    if (typeof d.contentPreview === "string") {
      return `${digestSummaryLead("fetch", url)} offloaded len=${d.contentPreview.length}`;
    }
    return digestSummaryLead("fetch", url);
  },
};

export function createTimeDigest(toolName: string): BbToolDigestModule {
  return {
    toolName,
    buildDigest(body) {
      return {
        ok: asBoolOk(body),
        preview: textFromToolBody(body) ?? strField(body, "datetime", "timezone"),
        error: strField(body, "error"),
      };
    },
    summarizeDigest(d) {
      if (typeof d.error === "string") return `${toolName} error=${d.error}`;
      if (typeof d.preview === "string") return `${toolName} ${d.preview}`;
      return `${toolName} ok`;
    },
  };
}
