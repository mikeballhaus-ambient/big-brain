import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  DatasetCatalogPatchBodySchema,
  DatasetCatalogUpsertBodySchema,
  EcanLabSettingsSchema,
  McpCatalogPatchBodySchema,
  McpCatalogUpsertBodySchema,
  OwmLedgerAppendSchema,
  ProgramTemplateUpsertBodySchema,
  suggestDatasetCompetenceId,
  suggestMcpCompetenceId,
  suggestProgramTemplateCompetenceId,
} from "@big-brain/shared";
import { listOwmCheckpoints } from "../ecan/owm-read.js";
import {
  listOwmLedgerEvents,
  appendOwmLedgerEvent,
  getOwmLedgerEventById,
} from "../ecan/owm-ledger-store.js";
import { buildOwmTurnTrace } from "../ecan/owm-turn-trace.js";
import { ecanAssuranceProfile } from "../ecan/p4-audit.js";
import { isEcanReferenceEnabled } from "../ecan/p4-audit.js";
import { getEcanEffectiveConfig } from "../ecan/ecan-effective.js";
import {
  clearEcanLabSettings,
  isEcanLabApiEnabled,
  readEcanLabSettings,
  writeEcanLabSettings,
} from "../ecan/ecan-lab-store.js";
import {
  listEcanTurnMetrics,
  summarizeNcpE,
} from "../ecan/turn-metrics-store.js";
import {
  listLlmJudgeReviews,
  summarizeLlmJudgeReviews,
} from "../ecan/llm-judge-store.js";
import { listOwmRollups } from "../ecan/owm-rollup-store.js";
import {
  continueSessionJudgeHold,
  getSessionJudgeHold,
  listPendingSessionJudgeHolds,
} from "../ecan/session-judge-hold-store.js";
import { loadMcpCompetenceCatalog } from "../ecan/competence-catalog.js";
import {
  deleteDatasetCatalogEntry,
  deleteMcpCatalogEntry,
  deleteProgramTemplateCatalogEntry,
  upsertDatasetCatalogEntry,
  upsertMcpCatalogEntry,
  upsertProgramTemplateCatalogEntry,
} from "../ecan/competence-catalog-mutate.js";
import { getDatasetById } from "../db/datasets.js";
import { getMcpServerById } from "../mcp/mcp-store.js";
import type { Env } from "../env.js";

const SessionParamsSchema = z.object({
  sessionId: z.string().uuid(),
});

const TurnParamsSchema = z.object({
  sessionId: z.string().uuid(),
  turnIndex: z.coerce.number().int().nonnegative(),
});

const LedgerQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(500).optional(),
});

const NcpQuerySchema = z.object({
  sessionId: z.string().uuid().optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
  assuranceProfile: z.enum(["baseline", "standard", "high-assurance"]).optional(),
  compiler: z.enum(["orchestrator", "p0"]).optional(),
});

export async function registerEcanRoutes(app: FastifyInstance, env: Env) {
  app.get("/api/v1/ecan/effective", async (_request, reply) => {
    if (!isEcanLabApiEnabled(env) && !isEcanReferenceEnabled(env)) {
      return reply.status(404).send({ error: "ECAN lab is disabled" });
    }
    return getEcanEffectiveConfig(env);
  });

  app.get("/api/v1/ecan/lab", async (_request, reply) => {
    if (!isEcanLabApiEnabled(env)) {
      return reply.status(404).send({ error: "ECAN lab is disabled" });
    }
    return {
      stored: readEcanLabSettings(env),
      effective: getEcanEffectiveConfig(env),
    };
  });

  app.delete("/api/v1/ecan/lab", async (_request, reply) => {
    if (!isEcanLabApiEnabled(env)) {
      return reply.status(404).send({ error: "ECAN lab is disabled" });
    }
    clearEcanLabSettings(env);
    return {
      stored: {},
      effective: getEcanEffectiveConfig(env),
    };
  });

  app.patch("/api/v1/ecan/lab", async (request, reply) => {
    if (!isEcanLabApiEnabled(env)) {
      return reply.status(404).send({ error: "ECAN lab is disabled" });
    }
    const parsed = EcanLabSettingsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Invalid lab settings",
        details: parsed.error.flatten(),
      });
    }
    const stored = writeEcanLabSettings(env, parsed.data);
    return {
      stored,
      effective: getEcanEffectiveConfig(env),
    };
  });

  app.get("/api/v1/ecan/config", async (_request, reply) => {
    const effective = getEcanEffectiveConfig(env);
    if (!effective.ecanReference && !effective.hostSettingsEnabled) {
      return reply.status(404).send({ error: "ECAN reference mode is disabled" });
    }
    return {
      ecanReference: effective.ecanReference,
      compactCompiler: effective.compactCompiler,
      ncpBenchmarkMode: effective.ncpBenchmarkMode,
      assuranceProfile: effective.assuranceProfile,
      chatPromptDebug: effective.chatPromptDebug,
      toolResultOffload: effective.toolResultOffload,
      hostSettingsEnabled: effective.hostSettingsEnabled,
      /** @deprecated Use hostSettingsEnabled */
      labEnabled: effective.hostSettingsEnabled,
    };
  });

  app.get("/api/v1/ecan/sessions/:sessionId/checkpoints", async (request, reply) => {
    if (!isEcanReferenceEnabled(env)) {
      return reply.status(404).send({ error: "ECAN reference mode is disabled" });
    }
    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid session id" });
    }
    const checkpoints = listOwmCheckpoints(params.data.sessionId);
    return { sessionId: params.data.sessionId, checkpoints };
  });

  app.get(
    "/api/v1/ecan/sessions/:sessionId/prompt-debug/:turnId",
    async (request, reply) => {
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = z
        .object({
          sessionId: z.string().uuid(),
          turnId: z.string().uuid(),
        })
        .safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid session or turn id" });
      }
      const { readChatPromptDebugTurn } = await import(
        "../ecan/chat-prompt-debug-log.js"
      );
      const data = await readChatPromptDebugTurn({
        env,
        ecanSessionId: params.data.sessionId,
        turnId: params.data.turnId,
      });
      if (!data) {
        return reply.status(404).send({ error: "Prompt debug turn not found" });
      }
      return data;
    },
  );

  app.get(
    "/api/v1/ecan/sessions/:sessionId/judge-holds",
    async (request, reply) => {
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = SessionParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid session id" });
      }
      const holds = listPendingSessionJudgeHolds(params.data.sessionId);
      return { sessionId: params.data.sessionId, holds };
    },
  );

  app.post(
    "/api/v1/ecan/sessions/:sessionId/judge-holds/:holdId/continue",
    async (request, reply) => {
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = z
        .object({
          sessionId: z.string().uuid(),
          holdId: z.string().uuid(),
        })
        .safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid session or hold id" });
      }
      const hold = getSessionJudgeHold(params.data.holdId);
      if (
        !hold ||
        hold.sessionId !== params.data.sessionId ||
        hold.status !== "pending"
      ) {
        return reply.status(404).send({ error: "Hold not found or not pending" });
      }
      const updated = continueSessionJudgeHold(params.data.holdId);
      appendOwmLedgerEvent({
        sessionId: params.data.sessionId,
        turnIndex: hold.turnIndex,
        eventType: "session_judge_continue",
        payload: { holdId: hold.id, verdict: hold.verdict },
      });
      return { hold: updated };
    },
  );

  app.get("/api/v1/ecan/sessions/:sessionId/rollups", async (request, reply) => {
    if (!isEcanReferenceEnabled(env)) {
      return reply.status(404).send({ error: "ECAN reference mode is disabled" });
    }
    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid session id" });
    }
    const q = LedgerQuerySchema.safeParse(request.query);
    const limit = q.success ? (q.data.limit ?? 20) : 20;
    const rollups = listOwmRollups(params.data.sessionId, limit);
    return { sessionId: params.data.sessionId, rollups };
  });

  app.get(
    "/api/v1/ecan/sessions/:sessionId/ledger/:eventId",
    async (request, reply) => {
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = SessionParamsSchema.safeParse(request.params);
      const eventId = (request.params as { eventId?: string }).eventId;
      if (!params.success || !eventId) {
        return reply.status(400).send({ error: "Invalid session or event id" });
      }
      const event = getOwmLedgerEventById(params.data.sessionId, eventId);
      if (!event) {
        return reply.status(404).send({ error: "Ledger event not found" });
      }
      let payload: unknown = {};
      try {
        payload = JSON.parse(event.payloadJson);
      } catch {
        payload = { raw: event.payloadJson };
      }
      return { sessionId: params.data.sessionId, event, payload };
    },
  );

  app.get("/api/v1/ecan/sessions/:sessionId/ledger", async (request, reply) => {
    if (!isEcanReferenceEnabled(env)) {
      return reply.status(404).send({ error: "ECAN reference mode is disabled" });
    }
    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid session id" });
    }
    const q = LedgerQuerySchema.safeParse(request.query);
    const limit = q.success ? (q.data.limit ?? 100) : 100;
    const events = listOwmLedgerEvents(params.data.sessionId, limit);
    return { sessionId: params.data.sessionId, events };
  });

  app.post("/api/v1/ecan/sessions/:sessionId/ledger", async (request, reply) => {
    if (!isEcanReferenceEnabled(env)) {
      return reply.status(404).send({ error: "ECAN reference mode is disabled" });
    }
    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid session id" });
    }
    const body = OwmLedgerAppendSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: "Invalid ledger append",
        details: body.error.flatten(),
      });
    }
    const allowed = new Set([
      "tool_result",
      "user_edit",
      "clarification",
      "todo_mutate",
    ]);
    if (!allowed.has(body.data.eventType)) {
      return reply.status(400).send({ error: "eventType not allowed" });
    }
    const turnIndex =
      body.data.turnIndex ??
      Math.max(
        0,
        listOwmCheckpoints(params.data.sessionId).length - 1,
      );
    const event = appendOwmLedgerEvent({
      sessionId: params.data.sessionId,
      turnIndex,
      eventType: body.data.eventType,
      payload: body.data.payload,
    });
    return { sessionId: params.data.sessionId, event };
  });

  app.get(
    "/api/v1/ecan/sessions/:sessionId/turns/:turnIndex/trace",
    async (request, reply) => {
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = TurnParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid session or turn" });
      }
      const trace = buildOwmTurnTrace(
        params.data.sessionId,
        params.data.turnIndex,
      );
      if (!trace) {
        return reply.status(404).send({ error: "Turn not found" });
      }
      return trace;
    },
  );

  app.get("/api/v1/ecan/ncp/report", async (request, reply) => {
    if (!isEcanReferenceEnabled(env)) {
      return reply.status(404).send({ error: "ECAN reference mode is disabled" });
    }
    const parsed = NcpQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid query", details: parsed.error.flatten() });
    }
    const limit = parsed.data.limit ?? 50;
    let rows = listEcanTurnMetrics(parsed.data.sessionId, limit);
    if (parsed.data.assuranceProfile) {
      rows = rows.filter((r) => r.assuranceProfile === parsed.data.assuranceProfile);
    }
    if (parsed.data.compiler) {
      rows = rows.filter((r) => r.compiler === parsed.data.compiler);
    }
    const judgeSummary = summarizeLlmJudgeReviews(parsed.data.sessionId);
    const judgeReviews = parsed.data.sessionId
      ? listLlmJudgeReviews(parsed.data.sessionId, Math.min(limit, 100))
      : [];
    const summary = summarizeNcpE(rows);
    return {
      framework: "ECAN",
      specVersion: "1.1",
      sessionId: parsed.data.sessionId,
      summary,
      epsilonNote:
        "Gross ε needs a paired baseline arm (a/c). Per-turn variable-slice ε lives on planeManifest.ncpESlices from chat done events; see docs/samples/ncp-reference-run.json.",
      llmJudge: {
        ...judgeSummary,
        recent: judgeReviews.slice(0, 10),
      },
      turns: rows,
    };
  });

  app.get("/api/v1/ecan/competence-catalog", async (request, reply) => {
    if (!isEcanReferenceEnabled(env)) {
      return reply.status(404).send({ error: "ECAN reference mode is disabled" });
    }
    const catalog = loadMcpCompetenceCatalog();
    const mcpServers = catalog.entries
      .filter((e) => e.kind === "mcp_server")
      .map((e) => ({
        mcpServerId: e.mcpServerId,
        name: e.name,
        competenceId: e.competenceId,
      }));
    const datasets = catalog.entries
      .filter((e) => e.kind === "dataset")
      .map((e) => ({
        datasetId: e.datasetId,
        name: e.name,
        competenceId: e.competenceId,
      }));
    const programTemplates = catalog.entries
      .filter((e) => e.kind === "program_template")
      .map((e) => ({
        competenceId: e.competenceId,
        name: e.name,
        template: e.template,
      }));
    return {
      version: catalog.version,
      mcpServers,
      datasets,
      programTemplates,
    };
  });

  const CatalogCompetenceIdParamsSchema = z.object({
    competenceId: z.string().min(8).max(64),
  });

  function catalogCompetenceIds(): string[] {
    return loadMcpCompetenceCatalog().entries.map((e) => e.competenceId);
  }

  app.post(
    "/api/v1/ecan/competence-catalog/program-templates",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const parsed = ProgramTemplateUpsertBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid program template",
          details: parsed.error.flatten(),
        });
      }
      const catalog = loadMcpCompetenceCatalog();
      const taken = catalog.entries
        .filter((e) => e.kind === "program_template")
        .map((e) => e.competenceId);
      const competenceId =
        parsed.data.competenceId ??
        suggestProgramTemplateCompetenceId(parsed.data.name, taken);
      if (taken.includes(competenceId)) {
        return reply.status(409).send({ error: "competenceId already exists" });
      }
      const entry = upsertProgramTemplateCatalogEntry(env, {
        ...parsed.data,
        competenceId,
      });
      return { entry };
    },
  );

  app.patch(
    "/api/v1/ecan/competence-catalog/program-templates/:competenceId",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = CatalogCompetenceIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid competenceId" });
      }
      const parsed = ProgramTemplateUpsertBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid program template",
          details: parsed.error.flatten(),
        });
      }
      if (
        parsed.data.competenceId !== undefined &&
        parsed.data.competenceId !== params.data.competenceId
      ) {
        return reply.status(400).send({
          error: "competenceId in body must match URL",
        });
      }
      const entry = upsertProgramTemplateCatalogEntry(env, {
        ...parsed.data,
        competenceId: params.data.competenceId,
      });
      return { entry };
    },
  );

  app.delete(
    "/api/v1/ecan/competence-catalog/program-templates/:competenceId",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = CatalogCompetenceIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid competenceId" });
      }
      const result = deleteProgramTemplateCatalogEntry(
        env,
        params.data.competenceId,
      );
      if (!result.deleted) {
        return reply.status(404).send({ error: result.reason ?? "Not found" });
      }
      return { deleted: true, competenceId: params.data.competenceId };
    },
  );

  app.post(
    "/api/v1/ecan/competence-catalog/mcp-servers",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const parsed = McpCatalogUpsertBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid MCP catalog row",
          details: parsed.error.flatten(),
        });
      }
      const server = getMcpServerById(env, parsed.data.mcpServerId);
      if (!server) {
        return reply.status(404).send({ error: "MCP server not found" });
      }
      const catalog = loadMcpCompetenceCatalog();
      const dup = catalog.entries.find(
        (e) => e.kind === "mcp_server" && e.mcpServerId === parsed.data.mcpServerId,
      );
      if (dup) {
        return reply.status(409).send({ error: "MCP server already in catalog" });
      }
      const taken = catalogCompetenceIds();
      const competenceId =
        parsed.data.competenceId ??
        suggestMcpCompetenceId(parsed.data.name, taken);
      if (taken.includes(competenceId)) {
        return reply.status(409).send({ error: "competenceId already exists" });
      }
      try {
        const entry = upsertMcpCatalogEntry(env, {
          competenceId,
          name: parsed.data.name,
          mcpServerId: parsed.data.mcpServerId,
        });
        return { entry };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upsert failed";
        return reply.status(409).send({ error: msg });
      }
    },
  );

  app.patch(
    "/api/v1/ecan/competence-catalog/mcp-servers/:competenceId",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = CatalogCompetenceIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid competenceId" });
      }
      const parsed = McpCatalogPatchBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid MCP catalog patch",
          details: parsed.error.flatten(),
        });
      }
      const catalog = loadMcpCompetenceCatalog();
      const existing = catalog.entries.find(
        (e) =>
          e.kind === "mcp_server" && e.competenceId === params.data.competenceId,
      );
      if (!existing || existing.kind !== "mcp_server") {
        return reply.status(404).send({ error: "MCP catalog row not found" });
      }
      const entry = upsertMcpCatalogEntry(env, {
        competenceId: params.data.competenceId,
        name: parsed.data.name,
        mcpServerId: existing.mcpServerId,
      });
      return { entry };
    },
  );

  app.delete(
    "/api/v1/ecan/competence-catalog/mcp-servers/:competenceId",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = CatalogCompetenceIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid competenceId" });
      }
      const result = deleteMcpCatalogEntry(env, params.data.competenceId);
      if (!result.deleted) {
        return reply.status(404).send({ error: result.reason ?? "Not found" });
      }
      return { deleted: true, competenceId: params.data.competenceId };
    },
  );

  app.post(
    "/api/v1/ecan/competence-catalog/datasets",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const parsed = DatasetCatalogUpsertBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid dataset catalog row",
          details: parsed.error.flatten(),
        });
      }
      const dataset = getDatasetById(parsed.data.datasetId);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const catalog = loadMcpCompetenceCatalog();
      const dup = catalog.entries.find(
        (e) => e.kind === "dataset" && e.datasetId === parsed.data.datasetId,
      );
      if (dup) {
        return reply.status(409).send({ error: "Dataset already in catalog" });
      }
      const taken = catalogCompetenceIds();
      const competenceId =
        parsed.data.competenceId ??
        suggestDatasetCompetenceId(parsed.data.name, taken);
      if (taken.includes(competenceId)) {
        return reply.status(409).send({ error: "competenceId already exists" });
      }
      try {
        const entry = upsertDatasetCatalogEntry(env, {
          competenceId,
          name: parsed.data.name,
          datasetId: parsed.data.datasetId,
        });
        return { entry };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upsert failed";
        return reply.status(409).send({ error: msg });
      }
    },
  );

  app.patch(
    "/api/v1/ecan/competence-catalog/datasets/:competenceId",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = CatalogCompetenceIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid competenceId" });
      }
      const parsed = DatasetCatalogPatchBodySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid dataset catalog patch",
          details: parsed.error.flatten(),
        });
      }
      const catalog = loadMcpCompetenceCatalog();
      const existing = catalog.entries.find(
        (e) =>
          e.kind === "dataset" && e.competenceId === params.data.competenceId,
      );
      if (!existing || existing.kind !== "dataset") {
        return reply.status(404).send({ error: "Dataset catalog row not found" });
      }
      const entry = upsertDatasetCatalogEntry(env, {
        competenceId: params.data.competenceId,
        name: parsed.data.name,
        datasetId: existing.datasetId,
      });
      return { entry };
    },
  );

  app.delete(
    "/api/v1/ecan/competence-catalog/datasets/:competenceId",
    async (request, reply) => {
      if (!isEcanLabApiEnabled(env)) {
        return reply.status(404).send({ error: "ECAN lab API is disabled" });
      }
      if (!isEcanReferenceEnabled(env)) {
        return reply.status(404).send({ error: "ECAN reference mode is disabled" });
      }
      const params = CatalogCompetenceIdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid competenceId" });
      }
      const result = deleteDatasetCatalogEntry(env, params.data.competenceId);
      if (!result.deleted) {
        return reply.status(404).send({ error: result.reason ?? "Not found" });
      }
      return { deleted: true, competenceId: params.data.competenceId };
    },
  );
}