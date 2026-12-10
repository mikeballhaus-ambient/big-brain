import type { ToolResultDigest } from "@big-brain/shared";
import { asBoolOk, strField } from "../shared.js";
import type { BbToolDigestModule } from "../types.js";

function delegationIdFrom(body: Record<string, unknown>): string | undefined {
  return strField(body, "id", "delegationId");
}

export function createDelegationDigest(
  toolName: string,
): BbToolDigestModule {
  return {
    toolName,
    buildDigest(body) {
      const digest: ToolResultDigest & { ok: boolean } = {
        ok: asBoolOk(body),
        error: strField(body, "error", "reason"),
      };
      const id = delegationIdFrom(body);
      if (id) digest.delegationId = id;
      const status = strField(body, "status");
      if (status) digest.note = status;
      return digest;
    },
    summarizeDigest(d) {
      if (typeof d.error === "string") return `${toolName} error=${d.error}`;
      const id =
        typeof d.delegationId === "string" ? ` id=${d.delegationId}` : "";
      const note = typeof d.note === "string" ? ` ${d.note}` : "";
      return `${toolName}${id}${note}`.trim();
    },
  };
}

export const delegationRequestTabDigest = createDelegationDigest(
  "delegation_request_tab",
);
export const delegationSubmitResultDigest = createDelegationDigest(
  "delegation_submit_result",
);
export const delegationGetDigest = createDelegationDigest("delegation_get");
