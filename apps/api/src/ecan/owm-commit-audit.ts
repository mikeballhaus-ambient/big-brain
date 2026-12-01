import type { EcanAssuranceProfile, OwmCheckpoint } from "@big-brain/shared";
import { episodicProjectionMode } from "@big-brain/shared";
import { auditToolCall } from "./p4-audit.js";

const SPAWN_TOOL_PATTERN =
  /(?:^|[\s_-])(spawn|subagent|sub-agent|delegate_agent|create_worker|fork_agent|child_session)(?:[\s_-]|$)/i;

export type OwmCommitAuditResult =
  | { ok: true }
  | { ok: false; reason: string };

export function auditOwmPreCommit(
  checkpoint: OwmCheckpoint,
  profile: EcanAssuranceProfile,
): OwmCommitAuditResult {
  if (profile === "baseline") return { ok: true };

  for (const toolName of checkpoint.toolNamesUsed) {
    const audit = auditToolCall(toolName, true, profile);
    if (!audit.ok) {
      return { ok: false, reason: `Turn memory blocked: ${audit.reason}` };
    }
    if (SPAWN_TOOL_PATTERN.test(toolName)) {
      return {
        ok: false,
        reason: "Turn memory blocked: spawn tool in used-tools list",
      };
    }
  }

  if (profile === "high-assurance") {
    const fields = checkpoint.provenanceByField ?? {};
    const ragProv = fields.ragDatasetIds ?? checkpoint.provenance;
    if (
      ragProv === "model_hypothesis" &&
      checkpoint.ragDatasetIds.length > 0
    ) {
      return {
        ok: false,
        reason:
          "High-assurance: model cannot commit retrieval scope to turn memory",
      };
    }

    const snap = checkpoint.episodicSnapshot?.trim();
    if (snap) {
      const epProv = fields.episodicSnapshot ?? checkpoint.provenance;
      const mode = episodicProjectionMode(
        profile,
        epProv,
        checkpoint.episodicInBand,
      );
      if (mode === "withheld") {
        return {
          ok: false,
          reason:
            "High-assurance: episodic memory must use the turn-memory markers (in-band commit)",
        };
      }
    }
  }

  return { ok: true };
}