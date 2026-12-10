import type { ToolResultDigest } from "@big-brain/shared";
import { asBoolOk, strField } from "../shared.js";
import type { BbToolDigestModule } from "../types.js";

export const memoryLedgerGetDigest: BbToolDigestModule = {
  toolName: "memory_ledger_get",
  buildDigest(body) {
    const digest: ToolResultDigest & { ok: boolean } = {
      ok: asBoolOk(body),
      error: strField(body, "error"),
    };
    const event = body.event;
    if (event && typeof event === "object") {
      const e = event as Record<string, unknown>;
      if (typeof e.id === "string") digest.ledgerEventId = e.id;
    }
    if (typeof body.owmLedgerId === "string") {
      digest.ledgerEventId = body.owmLedgerId;
    }
    return digest;
  },
  summarizeDigest(d) {
    if (typeof d.error === "string") return `memory_ledger_get error=${d.error}`;
    if (typeof d.ledgerEventId === "string") {
      return `memory_ledger_get id=${d.ledgerEventId}`;
    }
    return "memory_ledger_get ok";
  },
};

export const memoryLedgerAppendDigest: BbToolDigestModule = {
  toolName: "memory_ledger_append",
  buildDigest(body) {
    return {
      ok: asBoolOk(body),
      note: strField(body, "eventType") ?? "ledger append",
      error: strField(body, "error"),
    };
  },
  summarizeDigest(d) {
    if (typeof d.error === "string") return `memory_ledger_append error=${d.error}`;
    return `memory_ledger_append ${typeof d.note === "string" ? d.note : "ok"}`;
  },
};

export const memoryCheckpointListDigest: BbToolDigestModule = {
  toolName: "memory_checkpoint_list",
  buildDigest(body) {
    const checkpoints = Array.isArray(body.checkpoints)
      ? body.checkpoints
      : Array.isArray(body)
        ? body
        : [];
    return {
      ok: asBoolOk(body),
      checkpointCount: checkpoints.length,
    };
  },
  summarizeDigest(d) {
    return `memory_checkpoint_list n=${typeof d.checkpointCount === "number" ? d.checkpointCount : 0}`;
  },
};

export const memoryCheckpointGetDigest: BbToolDigestModule = {
  toolName: "memory_checkpoint_get",
  buildDigest(body) {
    return {
      ok: asBoolOk(body),
      turnIndex:
        typeof body.turnIndex === "number" ? body.turnIndex : undefined,
      note: body ? "checkpoint" : "empty",
    };
  },
  summarizeDigest(d) {
    return `memory_checkpoint_get turn=${typeof d.turnIndex === "number" ? d.turnIndex : "?"}`;
  },
};
