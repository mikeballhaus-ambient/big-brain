import {
  CompetenceProgramSchema,
  DEFAULT_SEEDED_MCP_NEURAL_MEMORY_SERVER_ID,
  DEFAULT_SEEDED_MCP_TODO_SERVER_ID,
  type CompetenceProgram,
  inferCompetenceIntentFromScope,
} from "@big-brain/shared";
import {
  ecanAssuranceProfile,
  isCompactCompilerEnabled,
  isEcanReferenceEnabled,
  isHighAssuranceEffective,
} from "./p4-audit.js";
import {
  auditRetrieveDatasetsSigned,
  getProgramTemplateById,
} from "./competence-catalog.js";
import {
  auditProgramFitsTemplate,
  selectProgramTemplateId,
  type ProgramTemplateTabScope,
} from "./program-template-audit.js";
import { compileCompetenceProgramP0 } from "./p0-compiler.js";
import type { Env } from "../env.js";

export function buildOrchestratorCompetenceProgram(input: {
  env: Env;
  lastUser: string;
  ragDatasetIds: string[];
  ragFocusDatasetIds: string[];
  ragTopK: number;
  useRag: boolean;
  toolsActive: boolean;
  mcpServerIds: string[];
  ecanSessionId?: string;
}): CompetenceProgram | undefined {
  if (!isEcanReferenceEnabled(input.env)) return undefined;

  const ragEnabled =
    input.useRag &&
    input.ragDatasetIds.length > 0 &&
    input.lastUser.trim().length > 0;

  const program: CompetenceProgram = {
    version: 1,
    intent: inferCompetenceIntentFromScope({
      useRag: input.useRag,
      datasetIdsInScope: input.ragDatasetIds,
      toolsActive: input.toolsActive,
      mcpServerIdsInScope: input.mcpServerIds,
    }),
    retrieve: {
      enabled: ragEnabled,
      datasetIds: input.ragDatasetIds,
      queries: input.lastUser.trim() ? [input.lastUser.trim()] : [],
      k: input.ragTopK,
      focusDatasetIds: input.ragFocusDatasetIds.length
        ? input.ragFocusDatasetIds
        : undefined,
    },
    tools: {
      enabled: input.toolsActive && input.mcpServerIds.length > 0,
      mcpServerIds: input.mcpServerIds,
    },
    memory: (() => {
      const neuralMemory = input.mcpServerIds.includes(
        DEFAULT_SEEDED_MCP_NEURAL_MEMORY_SERVER_ID,
      );
      const sessionTodos = input.mcpServerIds.includes(
        DEFAULT_SEEDED_MCP_TODO_SERVER_ID,
      );
      const owmKeys = neuralMemory || sessionTodos ? (["todo", "ledger"] as const) : [];
      const readKeys = input.ecanSessionId
        ? ["session", "checkpoint", ...owmKeys]
        : [];
      const writeKeys = input.ecanSessionId
        ? ["checkpoint", ...owmKeys]
        : [];
      return {
        sessionId: input.ecanSessionId,
        readKeys,
        writeKeys,
      };
    })(),
    compiler: "orchestrator",
  };

  return CompetenceProgramSchema.parse(program);
}

export type ProgramAuditResult =
  | { ok: true }
  | { ok: false; reason: string };

export function auditCompetenceProgramPreExec(
  program: CompetenceProgram,
  allowedDatasetIds: string[],
  allowedMcpServerIds: string[],
  options?: {
    env?: Env;
    assuranceProfile?: string;
    forcedTemplateId?: string;
    tabScope?: ProgramTemplateTabScope;
  },
): ProgramAuditResult {
  const dataCheck = CompetenceProgramSchema.safeParse(program);
  if (!dataCheck.success) {
    return { ok: false, reason: "CompetenceProgram schema validation failed" };
  }

  const allowedDs = new Set(allowedDatasetIds);
  for (const id of program.retrieve.datasetIds) {
    if (!allowedDs.has(id)) {
      return { ok: false, reason: `Dataset ${id} not in agent scope` };
    }
  }

  if (program.tools.enabled) {
    const allowedMcp = new Set(allowedMcpServerIds);
    for (const id of program.tools.mcpServerIds) {
      if (!allowedMcp.has(id)) {
        return { ok: false, reason: `MCP server ${id} not allowed this turn` };
      }
    }
  }

  if (program.retrieve.enabled && program.retrieve.queries.length === 0) {
    return { ok: false, reason: "Retrieve enabled without query" };
  }

  const profile =
    options?.assuranceProfile ??
    (options?.env ? ecanAssuranceProfile(options.env) : undefined);
  const highAssurance =
    profile === "high-assurance" ||
    (options?.env ? isHighAssuranceEffective(options.env) : false);
  if (highAssurance && options?.env) {
    if (program.retrieve.enabled && program.retrieve.datasetIds.length > 0) {
      const dsAudit = auditRetrieveDatasetsSigned(
        options.env,
        program.retrieve.datasetIds,
      );
      if (!dsAudit.ok) return dsAudit;
    }
    const templateId = selectProgramTemplateId(program, {
      forcedTemplateId: options.forcedTemplateId,
      tabScope: options.tabScope,
    });
    const template = getProgramTemplateById(templateId);
    if (!template) {
      return {
        ok: false,
        reason: `No signed program template for ${templateId}`,
      };
    }
    const tplAudit = auditProgramFitsTemplate(program, template);
    if (!tplAudit.ok) return tplAudit;
  }

  return { ok: true };
}

export function summarizeCompetenceProgram(
  program: CompetenceProgram,
) {
  return {
    intent: program.intent,
    compiler: program.compiler,
    retrieveEnabled: program.retrieve.enabled,
    toolServerCount: program.tools.mcpServerIds.length,
  };
}

export async function compileCompetenceProgramForTurn(input: {
  env: Env;
  lastUser: string;
  ragDatasetIds: string[];
  ragFocusDatasetIds: string[];
  ragTopK: number;
  useRag: boolean;
  toolsActive: boolean;
  mcpServerIds: string[];
  ecanSessionId?: string;
  allowedDatasetIds: string[];
  ecanEnabled?: boolean;
  compactCompiler?: boolean;
}): Promise<{
  program: CompetenceProgram | undefined;
  compileSource: "orchestrator" | "p0" | "none";
}> {
  const ecanOn =
    input.ecanEnabled !== undefined
      ? input.ecanEnabled
      : isEcanReferenceEnabled(input.env);
  const compactOn =
    input.compactCompiler !== undefined
      ? input.compactCompiler
      : isCompactCompilerEnabled(input.env);

  if (!ecanOn) {
    return { program: undefined, compileSource: "none" };
  }

  if (compactOn) {
    const p0 = await compileCompetenceProgramP0({
      env: input.env,
      lastUser: input.lastUser,
      allowedDatasetIds: input.allowedDatasetIds,
      allowedMcpServerIds: input.mcpServerIds,
      ragTopK: input.ragTopK,
      ecanSessionId: input.ecanSessionId,
      useRag: input.useRag,
      toolsActive: input.toolsActive,
    });
    if (p0) {
      return { program: p0, compileSource: "p0" };
    }
  }

  const orchestrator = buildOrchestratorCompetenceProgram({
    env: input.env,
    lastUser: input.lastUser,
    ragDatasetIds: input.ragDatasetIds,
    ragFocusDatasetIds: input.ragFocusDatasetIds,
    ragTopK: input.ragTopK,
    useRag: input.useRag,
    toolsActive: input.toolsActive,
    mcpServerIds: input.mcpServerIds,
    ecanSessionId: input.ecanSessionId,
  });
  return { program: orchestrator, compileSource: "orchestrator" };
}