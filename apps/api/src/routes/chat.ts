import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  ChatStreamRequestSchema,
  type ChatMessage,
  type ChatToolActivityItem,
  type RagHit,
  formatMcpToolsSystemBlock,
  formatEcanEpisodicTurnInstruction,
  type PlaneManifest,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { resolveLlmModelId } from "../llm/chat-model-id.js";
import { getCompanion } from "../companion-store.js";
import { resolveEffectiveSystemPromptForChat } from "../training/resolve-chat-system-prompt.js";
import { getDatasetById } from "../db/datasets.js";
import { ragDatasetIdsForRequest } from "../rag/chat-rag-datasets.js";
import { retrieveRagHits } from "../rag/retrieve.js";
import { buildRagSystemPrompt } from "../rag/rag-prompt.js";
import { resolveMcpServersForChat } from "../mcp/resolve-servers.js";
import { connectMcpServersForChat } from "../mcp/mcp-chat-session.js";
import { buildOpenAiToolsFromServers } from "../mcp/tool-schema.js";
import { runMcpToolAgentLoop, type LlmChatMessage } from "../mcp/chat-tool-loop.js";
import { streamPlainLlmChat } from "./chat-stream-plain.js";
import {
  assertRagScopeOrThrow,
  estimateMessagesChars,
  finalizeEcanTurn,
  makeToolAuditCallback,
} from "../ecan/chat-turn.js";
import {
  auditCompetenceProgramPreExec,
  compileCompetenceProgramForTurn,
  summarizeCompetenceProgram,
} from "../ecan/competence-program.js";
import { filterMcpServersByAssurance } from "../ecan/competence-catalog.js";
import { ecanAssuranceProfile, isEcanReferenceEnabled } from "../ecan/p4-audit.js";
import { orchestratorTodosFromUserMessage } from "../ecan/owm-todo-orchestrator.js";
import { getActiveChildDelegation } from "../session-delegation-store.js";
import { DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID } from "@big-brain/shared";
import {
  assertBenchArmAllowed,
  resolveNcpBench,
} from "../ecan/ncp-bench.js";
import { getEcanEffectiveConfig } from "../ecan/ecan-effective.js";
import {
  isEcanLabApiEnabled,
  readEcanLabSettings,
} from "../ecan/ecan-lab-store.js";
import { projectMessagesForNcp } from "../ecan/ncp-prompt-projection.js";
import { estimatePromptTokens } from "../ecan/plane-manifest.js";
import { resolveEpisodicSnapshotFromTurn } from "../ecan/owm-episodic-snapshot.js";
import { scheduleOptionalLlmJudge } from "../ecan/ncp-llm-judge.js";
import { checkSessionExecutionBlocked } from "../ecan/session-execution-gate.js";
import type { NcpBenchArm } from "@big-brain/shared";

function sseLine(reply: { raw: NodeJS.WritableStream }, data: unknown) {
  reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
}

function lastUserMessage(messages: ChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === "user") return messages[i]!.content;
  }
  return "";
}

function openAiMessagesForLlm(
  userMessages: ChatMessage[],
  systemPrompt: string,
): ChatMessage[] {
  const withoutSystem = userMessages.filter((m) => m.role !== "system");
  return [{ role: "system", content: systemPrompt }, ...withoutSystem];
}

export async function registerChatRoutes(app: FastifyInstance, env: Env) {
  app.post("/api/v1/chat/stream", async (request, reply) => {
    const parsed = ChatStreamRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Invalid chat request",
        details: parsed.error.flatten(),
      });
    }

    const effective = getEcanEffectiveConfig(env);
    let ncpBenchArm = parsed.data.ncpBenchArm;
    if (
      !ncpBenchArm &&
      effective.ncpBenchmarkMode &&
      effective.chatApplyDefaultBenchArm &&
      effective.defaultNcpBenchArm
    ) {
      ncpBenchArm = effective.defaultNcpBenchArm;
    }

    try {
      assertBenchArmAllowed(env, ncpBenchArm);
    } catch (err) {
      return reply.status(400).send({
        error: err instanceof Error ? err.message : "Invalid NCP bench arm",
      });
    }

    const bench = resolveNcpBench(env, ncpBenchArm);
    const benchArmForManifest: NcpBenchArm | undefined =
      bench.arm === "production" ? undefined : bench.arm;

    const companion = getCompanion(env);
    const clientMessages = parsed.data.messages;
    let userMessages = clientMessages;

    const ecanSessionId =
      bench.ecanEnabled
        ? (parsed.data.ecanSessionId ?? randomUUID())
        : parsed.data.ecanSessionId;

    if (ecanSessionId) {
      const execGate = checkSessionExecutionBlocked(env, ecanSessionId);
      if (execGate.blocked) {
        return reply.status(423).send({
          error: execGate.error,
          riskCode: execGate.riskCode,
        });
      }
    }

    const assuranceForProjection = ecanAssuranceProfile(env);
    userMessages = projectMessagesForNcp(
      bench.promptProjection,
      ecanSessionId,
      userMessages,
      assuranceForProjection,
    );
    const promptMessageCount = userMessages.length;
    const lastUser = lastUserMessage(userMessages);

    const hasExplicitDatasetScope = parsed.data.datasetIds !== undefined;
    let ragDatasetIds = ragDatasetIdsForRequest(
      companion.datasetIds,
      hasExplicitDatasetScope ? parsed.data.datasetIds : undefined,
    );
    if (bench.ecanEnabled) {
      try {
        assertRagScopeOrThrow(env, ragDatasetIds, companion.datasetIds);
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "RAG scope rejected by P4",
        });
      }
    }
    if (parsed.data.useRag && hasExplicitDatasetScope) {
      request.log.debug(
        { ragDatasetIds, requested: parsed.data.datasetIds },
        "chat rag dataset scope",
      );
    }
    const ragFocusDatasetIds = companion.ragFocusDatasetIds.filter((id) =>
      ragDatasetIds.includes(id),
    );

    const activeDatasetNames = ragDatasetIds
      .map((id) => getDatasetById(id)?.name)
      .filter((name): name is string => Boolean(name));

    const { servers: mcpServers, toolsActive } = resolveMcpServersForChat(
      env,
      parsed.data.mcpServerIds,
      parsed.data.useTools,
    );
    let mcpServerIds = mcpServers.map((s) => s.id);
    const assuranceProfile = ecanAssuranceProfile(env);
    const catalogFilter =
      bench.ecanEnabled
        ? filterMcpServersByAssurance(env, mcpServerIds, assuranceProfile)
        : { allowed: mcpServerIds, rejected: [] as string[] };
    if (
      bench.ecanEnabled &&
      assuranceProfile === "high-assurance" &&
      catalogFilter.rejected.length > 0
    ) {
      request.log.warn(
        { rejected: catalogFilter.rejected },
        "ECAN high-assurance: unsigned MCP servers removed",
      );
    }
    mcpServerIds = catalogFilter.allowed;
    let mcpServersFiltered =
      catalogFilter.rejected.length > 0
        ? mcpServers.filter((s) => mcpServerIds.includes(s.id))
        : mcpServers;
    let forcedProgramTemplateId: string | undefined;
    let effectiveUseRag = parsed.data.useRag;
    const childDelegation = ecanSessionId
      ? getActiveChildDelegation(ecanSessionId)
      : undefined;
    if (
      childDelegation &&
      childDelegation.childSessionId === ecanSessionId
    ) {
      const childDel = childDelegation;
      forcedProgramTemplateId =
        childDel.childProgramTemplateId ?? "bb.program.delegate-child.v1";
      if (childDel.childDatasetIds.length > 0) {
        const allowed = new Set(childDel.childDatasetIds);
        ragDatasetIds = ragDatasetIds.filter((id) => allowed.has(id));
      }
      if (!childDel.ragEnabled) {
        effectiveUseRag = false;
      }
      if (childDel.childMcpServerIds.length > 0) {
        const allow = new Set(childDel.childMcpServerIds);
        mcpServerIds = mcpServerIds.filter((id) => allow.has(id));
      }
      mcpServerIds = mcpServerIds.filter(
        (id) => id !== DEFAULT_SEEDED_MCP_DELEGATION_SERVER_ID,
      );
      mcpServersFiltered = mcpServers.filter((s) =>
        mcpServerIds.includes(s.id),
      );
    }

    if (
      toolsActive &&
      mcpServerIds.length === 0 &&
      assuranceProfile === "high-assurance"
    ) {
      return reply.status(400).send({
        error:
          "No signed MCP competencies for this turn (high-assurance profile)",
      });
    }

    const { program: competenceProgram, compileSource } =
      await compileCompetenceProgramForTurn({
        env,
        lastUser,
        ragDatasetIds,
        ragFocusDatasetIds,
        ragTopK: companion.ragTopK,
        useRag: effectiveUseRag,
        toolsActive,
        mcpServerIds,
        ecanSessionId,
        allowedDatasetIds: companion.datasetIds,
        ecanEnabled: bench.ecanEnabled,
        compactCompiler: bench.compactCompiler,
      });
    const competenceProgramSummary = competenceProgram
      ? summarizeCompetenceProgram(competenceProgram)
      : undefined;
    const labTemplateId =
      assuranceProfile === "high-assurance" && isEcanLabApiEnabled(env)
        ? readEcanLabSettings(env).assuranceProgramTemplateId
        : undefined;
    const competenceTemplateId =
      forcedProgramTemplateId ?? labTemplateId;

    if (competenceProgram) {
      const programAudit = auditCompetenceProgramPreExec(
        competenceProgram,
        companion.datasetIds,
        mcpServerIds,
        { env, assuranceProfile, forcedTemplateId: competenceTemplateId },
      );
      if (!programAudit.ok) {
        return reply.status(400).send({ error: programAudit.reason });
      }
      request.log.debug(
        { competenceProgram: competenceProgramSummary },
        `ECAN compile (CompetenceProgram, ${compileSource})`,
      );
    }

    let ragHits: RagHit[] = [];
    let ragRetrievalErrors: string[] = [];
    const ragAttempted =
      competenceProgram?.retrieve.enabled ??
      (effectiveUseRag &&
        ragDatasetIds.length > 0 &&
        lastUser.trim().length > 0);
    const retrieveQuery =
      competenceProgram?.retrieve.queries[0] ?? lastUser;
    const retrieveK = competenceProgram?.retrieve.k ?? companion.ragTopK;

    if (ragAttempted) {
      const retrieved = await retrieveRagHits(
        env,
        retrieveQuery,
        ragDatasetIds,
        retrieveK,
        { focusDatasetIds: ragFocusDatasetIds },
      );
      ragHits = retrieved.hits;
      ragRetrievalErrors = retrieved.errors;
      if (ragRetrievalErrors.length > 0) {
        request.log.warn(
          { errors: ragRetrievalErrors, hitCount: ragHits.length },
          "RAG retrieval had errors",
        );
      }
    }
    const ragRetrievalFailed =
      ragAttempted && ragHits.length === 0 && ragRetrievalErrors.length > 0;
    const ragRetrievalErrorHint =
      ragRetrievalErrors[0]?.slice(0, 200) ?? undefined;

    const buildStreamDoneRag = () => ({
      ragHits: ragHits.length > 0 ? ragHits : undefined,
      ragFootnote: ragAttempted
        ? {
            attempted: true,
            searchedDatasetNames: activeDatasetNames,
            hitCount: ragHits.length,
            retrievalFailed: ragRetrievalFailed || undefined,
            retrievalErrorHint: ragRetrievalErrorHint,
          }
        : undefined,
    });

    const applySessionTodosFromUser = () => {
      if (!ecanSessionId) return;
      orchestratorTodosFromUserMessage({
        sessionId: ecanSessionId,
        lastUser,
        assuranceProfile: isEcanReferenceEnabled(env)
          ? ecanAssuranceProfile(env)
          : "baseline",
      });
    };

    const ecanEpisodicTurn =
      bench.ecanEnabled && Boolean(ecanSessionId);

    const finishOptionalLlmJudge = (
      planeManifest: PlaneManifest | undefined,
      assistantPublicText: string,
    ) => {
      if (!planeManifest || !ecanSessionId) return;
      scheduleOptionalLlmJudge({
        env,
        sessionId: ecanSessionId,
        manifest: planeManifest,
        assistantPublicText,
        ecanReferenceEnabled: bench.ecanEnabled,
      });
    };

    const buildEcanDone = (
      extras: {
        toolsUsed: boolean;
        llmMessages: ChatMessage[];
        toolNamesUsed: string[];
        toolCallsAllowed: number;
        p4BlockedCount: number;
        spawnBlocked: boolean;
        toolRoundCount: number;
        outputCharEstimate?: number;
        assistantText: string;
        rawAssistantText: string;
        toolActivity?: ChatToolActivityItem[];
        episodicSnapshot?: string;
        episodicSnapshotProvenance?:
          | import("@big-brain/shared").OwmProvenance;
        episodicInBand?: boolean;
      },
    ) => {
      applySessionTodosFromUser();
      const systemContent =
        extras.llmMessages.find((m) => m.role === "system")?.content ??
        systemPrompt;
      const counterfactualPromptTokens = estimatePromptTokens(
        estimateMessagesChars(
          openAiMessagesForLlm(clientMessages, systemContent),
        ),
      );

      const ecan = finalizeEcanTurn({
        env,
        ecanEnabled: bench.ecanEnabled,
        sessionId: ecanSessionId,
        ncpBenchArm: benchArmForManifest,
        promptProjection: bench.promptProjection,
        promptMessageCount,
        lastUser,
        ragDatasetIds,
        companionDatasetIds: companion.datasetIds,
        ragHitCount: ragHits.length,
        toolsUsed: extras.toolsUsed,
        promptCharEstimate: estimateMessagesChars(extras.llmMessages),
        outputCharEstimate: extras.outputCharEstimate,
        toolCallsAllowed: extras.toolCallsAllowed,
        p4BlockedCount: extras.p4BlockedCount,
        spawnBlocked: extras.spawnBlocked,
        toolRoundCount: extras.toolRoundCount,
        toolNamesUsed: extras.toolNamesUsed,
        competenceProgram: competenceProgramSummary,
        competenceProgramFull: competenceProgram,
        compiler: competenceProgram?.compiler,
        p0CompilePass: compileSource === "p0",
        counterfactualPromptTokens,
        episodicSnapshot: extras.episodicSnapshot,
        episodicSnapshotProvenance: extras.episodicSnapshotProvenance,
        episodicInBand: extras.episodicInBand,
      });
      return {
        planeManifest: ecan.planeManifest,
        ecanSessionId: ecan.ecanSessionId,
      };
    };

    const presentEcanAssistantTurn = (
      rawAssistantText: string,
      p4BlockedCount: number,
      toolActivity?: ChatToolActivityItem[],
    ) => {
      if (!ecanEpisodicTurn) {
        return {
          publicText: rawAssistantText,
          episodicSnapshot: undefined as string | undefined,
          episodicSnapshotProvenance: undefined as
            | import("@big-brain/shared").OwmProvenance
            | undefined,
          episodicInBand: undefined as boolean | undefined,
        };
      }
      const resolved = resolveEpisodicSnapshotFromTurn(rawAssistantText, {
        lastUser,
        assistantText: rawAssistantText,
        toolActivity,
        ragHitCount: ragHits.length,
        p4BlockedCount,
      });
      return {
        publicText: resolved.publicText,
        episodicSnapshot: resolved.text,
        episodicSnapshotProvenance: resolved.provenance,
        episodicInBand: resolved.fromInBandCommit,
      };
    };

    let systemPrompt = buildRagSystemPrompt(
      resolveEffectiveSystemPromptForChat(env),
      ragHits,
      companion.ragExtraGroundingRules,
      ragFocusDatasetIds,
      activeDatasetNames,
      {
        mcpToolsEnabled: toolsActive && mcpServersFiltered.length > 0,
        userQuery: lastUser,
        retrievalFailed: ragRetrievalFailed,
      },
    );
    if (ecanEpisodicTurn) {
      systemPrompt += `\n\n${formatEcanEpisodicTurnInstruction()}`;
    }

    const resolved = await resolveLlmModelId(env);
    let llmMessages = openAiMessagesForLlm(userMessages, systemPrompt);

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    });

    const toolActivity: ChatToolActivityItem[] = [];
    const write = (data: Record<string, unknown>) => {
      if (data.type === "tool_call_done") {
        toolActivity.push({
          toolCallId: String(data.toolCallId ?? ""),
          toolName: String(data.toolName ?? ""),
          serverName:
            typeof data.serverName === "string" ? data.serverName : undefined,
          ok: Boolean(data.ok),
          resultPreview:
            typeof data.resultPreview === "string"
              ? data.resultPreview
              : undefined,
          durationMs:
            typeof data.durationMs === "number" ? data.durationMs : undefined,
        });
      }
      sseLine(reply, data);
    };

    const fail = (message: string) => {
      sseLine(reply, { type: "error", message });
      reply.raw.end();
    };

    try {
      if (
        competenceProgram
          ? competenceProgram.tools.enabled && mcpServersFiltered.length > 0
          : toolsActive && mcpServersFiltered.length > 0
      ) {
        if (ragHits.length > 0) {
          sseLine(reply, { type: "rag_hits", hits: ragHits });
        }

        let connected;
        try {
          connected = await connectMcpServersForChat(mcpServersFiltered, env);
        } catch (err) {
          fail(
            err instanceof Error
              ? err.message
              : "Failed to connect MCP servers",
          );
          return;
        }

        const { tools, routes } = await buildOpenAiToolsFromServers(connected);

          const toolPromptLines = tools.map((t) => ({
            openAiName: t.function.name,
            description: t.function.description,
          }));
          const systemWithMcp =
            llmMessages.find((m) => m.role === "system")?.content ?? systemPrompt;
          const mergedSystem =
            systemWithMcp +
            formatMcpToolsSystemBlock(
              mcpServersFiltered.map((s) => s.name),
              toolPromptLines,
            );
          llmMessages = openAiMessagesForLlm(userMessages, mergedSystem);

          if (tools.length === 0) {
            request.log.warn("MCP connected but no tools listed — plain chat");
            const { assistantText: rawAssistantText, messageId } =
              await streamPlainLlmChat({
                env,
                modelId: resolved.modelId,
                llmMessages,
                temperature: companion.temperature,
                ragHits: [],
                stripEcanEpisodicFromStream: ecanEpisodicTurn,
                write: (data) => sseLine(reply, data),
              });
            const presented = presentEcanAssistantTurn(
              rawAssistantText || "",
              0,
              toolActivity.length ? toolActivity : undefined,
            );
            const assistantMessage: ChatMessage = {
              role: "assistant",
              content: presented.publicText || "(empty response)",
            };
            const ecanExtras = buildEcanDone({
              toolsUsed: false,
              llmMessages,
              toolNamesUsed: [],
              toolCallsAllowed: 0,
              p4BlockedCount: 0,
              spawnBlocked: false,
              toolRoundCount: 0,
              outputCharEstimate: (presented.publicText || "").length,
              assistantText: presented.publicText || "",
              rawAssistantText: rawAssistantText || "",
              episodicSnapshot: presented.episodicSnapshot,
              episodicSnapshotProvenance: presented.episodicSnapshotProvenance,
              episodicInBand: presented.episodicInBand,
              toolActivity: toolActivity.length ? toolActivity : undefined,
            });
            finishOptionalLlmJudge(
              ecanExtras.planeManifest,
              presented.publicText || "",
            );
            sseLine(reply, {
              type: "done",
              messageId,
              assistantMessage,
              ...buildStreamDoneRag(),
              ...ecanExtras,
            });
            reply.raw.end();
            return;
          }

          const agentMessages: LlmChatMessage[] = llmMessages.map((m) => ({
            role: m.role as "system" | "user",
            content: m.content,
          }));

          const loopResult = await runMcpToolAgentLoop({
            env,
            modelId: resolved.modelId,
            messages: agentMessages,
            tools,
            routes,
            connected,
            temperature: companion.temperature,
            write,
            auditTool: bench.ecanEnabled
              ? makeToolAuditCallback(env)
              : undefined,
            stripEcanEpisodicFromStream: ecanEpisodicTurn,
          });

          const messageId = randomUUID();
          const presented = presentEcanAssistantTurn(
            loopResult.assistantText || "",
            loopResult.p4BlockedCount,
            toolActivity.length ? toolActivity : undefined,
          );
          const assistantMessage: ChatMessage = {
            role: "assistant",
            content: presented.publicText || "(empty response)",
          };
          const ecanExtras = buildEcanDone({
            toolsUsed: true,
            llmMessages,
            toolNamesUsed: loopResult.toolNamesUsed,
            toolCallsAllowed: loopResult.toolNamesUsed.length,
            p4BlockedCount: loopResult.p4BlockedCount,
            spawnBlocked: loopResult.spawnBlocked,
            toolRoundCount: loopResult.toolRoundCount,
            outputCharEstimate: (presented.publicText || "").length,
            assistantText: presented.publicText || "",
            rawAssistantText: loopResult.assistantText || "",
            episodicSnapshot: presented.episodicSnapshot,
            episodicSnapshotProvenance: presented.episodicSnapshotProvenance,
            episodicInBand: presented.episodicInBand,
            toolActivity: toolActivity.length ? toolActivity : undefined,
          });
          finishOptionalLlmJudge(
            ecanExtras.planeManifest,
            presented.publicText || "",
          );
          sseLine(reply, {
            type: "done",
            messageId,
            assistantMessage,
            ...buildStreamDoneRag(),
            toolActivity: toolActivity.length > 0 ? toolActivity : undefined,
            ...ecanExtras,
          });
          reply.raw.end();
        return;
      }

      const { assistantText: rawAssistantText, messageId } =
        await streamPlainLlmChat({
          env,
          modelId: resolved.modelId,
          llmMessages,
          temperature: companion.temperature,
          ragHits,
          stripEcanEpisodicFromStream: ecanEpisodicTurn,
          write: (data) => sseLine(reply, data),
        });

      const presented = presentEcanAssistantTurn(rawAssistantText || "", 0);
      const assistantMessage: ChatMessage = {
        role: "assistant",
        content: presented.publicText || "(empty response)",
      };
      const ecanExtras = buildEcanDone({
        toolsUsed: toolsActive && mcpServersFiltered.length > 0,
        llmMessages,
        toolNamesUsed: [],
        toolCallsAllowed: 0,
        p4BlockedCount: 0,
        spawnBlocked: false,
        toolRoundCount: 0,
        outputCharEstimate: (presented.publicText || "").length,
        assistantText: presented.publicText || "",
        rawAssistantText: rawAssistantText || "",
        episodicSnapshot: presented.episodicSnapshot,
        episodicSnapshotProvenance: presented.episodicSnapshotProvenance,
        episodicInBand: presented.episodicInBand,
      });
      finishOptionalLlmJudge(
        ecanExtras.planeManifest,
        presented.publicText || "",
      );
      sseLine(reply, {
        type: "done",
        messageId,
        assistantMessage,
        ...buildStreamDoneRag(),
        ...ecanExtras,
      });
      reply.raw.end();
    } catch (err) {
      request.log.error({ err }, "chat stream failed");
      fail(err instanceof Error ? err.message : "stream failed");
    }
  });
}