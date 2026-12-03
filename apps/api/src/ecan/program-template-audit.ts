import type {
  CompetenceProgram,
  CompetenceProgramTemplate,
} from "@big-brain/shared";

import { DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID } from "@big-brain/shared";

/** Chat tab Knowledge + MCP toggles — same basis as host-derived program intent. */
export type ProgramTemplateTabScope = {
  useRag: boolean;
  datasetIdsInScope: string[];
  toolsActive: boolean;
  mcpServerIdsInScope: string[];
};

export function selectProgramTemplateId(
  program: CompetenceProgram,
  options?: {
    forcedTemplateId?: string;
    tabScope?: ProgramTemplateTabScope;
  },
): string {
  if (options?.forcedTemplateId) return options.forcedTemplateId;
  const delegationId = DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID;
  const mcpIds = program.tools.mcpServerIds;
  if (
    mcpIds.length === 1 &&
    mcpIds[0] === delegationId
  ) {
    return "bb.program.delegate-parent.v1";
  }
  const scope = options?.tabScope;
  const ragAllowed = scope
    ? scope.useRag && scope.datasetIdsInScope.length > 0
    : program.retrieve.enabled;
  const toolsAllowed = scope
    ? scope.toolsActive && scope.mcpServerIdsInScope.length > 0
    : program.tools.enabled && program.tools.mcpServerIds.length > 0;
  if (ragAllowed && toolsAllowed) return "bb.program.mixed-rag-tools.v1";
  if (toolsAllowed) return "bb.program.tool-task.v1";
  if (ragAllowed) return "bb.program.answer-with-rag.v1";
  return "bb.program.answer-with-rag.v1";
}

export function auditProgramFitsTemplate(
  program: CompetenceProgram,
  template: CompetenceProgramTemplate,
): { ok: true } | { ok: false; reason: string } {
  if (program.intent !== template.intent) {
    return {
      ok: false,
      reason: `Program intent ${program.intent} does not match template ${template.intent}`,
    };
  }
  if (template.compiler && program.compiler !== template.compiler) {
    return {
      ok: false,
      reason: `Compiler ${program.compiler} not allowed by template`,
    };
  }
  if (!template.retrieve.enabled && program.retrieve.enabled) {
    return { ok: false, reason: "Template disallows retrieve" };
  }
  if (program.retrieve.enabled) {
    if (program.retrieve.k > template.retrieve.maxK) {
      return {
        ok: false,
        reason: `Retrieve k=${program.retrieve.k} exceeds template maxK=${template.retrieve.maxK}`,
      };
    }
    if (program.retrieve.datasetIds.length > template.retrieve.maxDatasetCount) {
      return {
        ok: false,
        reason: `Too many retrieve datasets for template`,
      };
    }
  }
  if (!template.tools.enabled && program.tools.enabled) {
    return { ok: false, reason: "Template disallows tools" };
  }
  if (program.tools.mcpServerIds.length > template.tools.maxMcpServerCount) {
    return { ok: false, reason: "Too many MCP servers for template" };
  }
  if (template.tools.allowedMcpServerIds?.length) {
    const allowed = new Set(template.tools.allowedMcpServerIds);
    for (const id of program.tools.mcpServerIds) {
      if (!allowed.has(id)) {
        return {
          ok: false,
          reason: `MCP server ${id} not in template allowlist`,
        };
      }
    }
  }
  if (template.memory?.allowedReadKeys?.length) {
    const allowed = new Set(template.memory.allowedReadKeys);
    for (const key of program.memory.readKeys) {
      if (!allowed.has(key)) {
        return {
          ok: false,
          reason: `Memory read key ${key} not in template`,
        };
      }
    }
  }
  if (template.memory?.allowedWriteKeys?.length) {
    const allowed = new Set(template.memory.allowedWriteKeys);
    for (const key of program.memory.writeKeys) {
      if (!allowed.has(key)) {
        return {
          ok: false,
          reason: `Memory write key ${key} not in template`,
        };
      }
    }
  }
  return { ok: true };
}