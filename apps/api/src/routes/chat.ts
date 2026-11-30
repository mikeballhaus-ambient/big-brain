import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  ChatStreamRequestSchema,
  type ChatMessage,
  type ChatToolActivityItem,
  type RagHit,
  formatMcpToolsSystemBlock,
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

    const companion = getCompanion(env);
    const userMessages = parsed.data.messages;
    const lastUser = lastUserMessage(userMessages);

    const hasExplicitDatasetScope = parsed.data.datasetIds !== undefined;
    const ragDatasetIds = ragDatasetIdsForRequest(
      companion.datasetIds,
      hasExplicitDatasetScope ? parsed.data.datasetIds : undefined,
    );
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

    let ragHits: RagHit[] = [];
    let ragRetrievalErrors: string[] = [];
    const ragAttempted =
      parsed.data.useRag && ragDatasetIds.length > 0 && lastUser.trim().length > 0;
    if (ragAttempted) {
      const retrieved = await retrieveRagHits(
        env,
        lastUser,
        ragDatasetIds,
        companion.ragTopK,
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

    const { servers: mcpServers, toolsActive } = resolveMcpServersForChat(
      env,
      parsed.data.mcpServerIds,
      parsed.data.useTools,
    );

    let systemPrompt = buildRagSystemPrompt(
      resolveEffectiveSystemPromptForChat(env),
      ragHits,
      companion.ragExtraGroundingRules,
      ragFocusDatasetIds,
      activeDatasetNames,
      {
        mcpToolsEnabled: toolsActive && mcpServers.length > 0,
        userQuery: lastUser,
        retrievalFailed: ragRetrievalFailed,
      },
    );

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
      if (toolsActive && mcpServers.length > 0) {
        if (ragHits.length > 0) {
          sseLine(reply, { type: "rag_hits", hits: ragHits });
        }

        let connected;
        try {
          connected = await connectMcpServersForChat(mcpServers, env);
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
              mcpServers.map((s) => s.name),
              toolPromptLines,
            );
          llmMessages = openAiMessagesForLlm(userMessages, mergedSystem);

          if (tools.length === 0) {
            request.log.warn("MCP connected but no tools listed — plain chat");
            const { assistantText, messageId } = await streamPlainLlmChat({
              env,
              modelId: resolved.modelId,
              llmMessages,
              temperature: companion.temperature,
              ragHits: [],
              write: (data) => sseLine(reply, data),
            });
            const assistantMessage: ChatMessage = {
              role: "assistant",
              content: assistantText || "(empty response)",
            };
            sseLine(reply, {
              type: "done",
              messageId,
              assistantMessage,
              ...buildStreamDoneRag(),
            });
            reply.raw.end();
            return;
          }

          const agentMessages: LlmChatMessage[] = llmMessages.map((m) => ({
            role: m.role as "system" | "user",
            content: m.content,
          }));

          const assistantText = await runMcpToolAgentLoop({
            env,
            modelId: resolved.modelId,
            messages: agentMessages,
            tools,
            routes,
            connected,
            temperature: companion.temperature,
            write,
          });

          const messageId = randomUUID();
          const assistantMessage: ChatMessage = {
            role: "assistant",
            content: assistantText || "(empty response)",
          };
          sseLine(reply, {
            type: "done",
            messageId,
            assistantMessage,
            ...buildStreamDoneRag(),
            toolActivity: toolActivity.length > 0 ? toolActivity : undefined,
          });
          reply.raw.end();
        return;
      }

      const { assistantText, messageId } = await streamPlainLlmChat({
        env,
        modelId: resolved.modelId,
        llmMessages,
        temperature: companion.temperature,
        ragHits,
        write: (data) => sseLine(reply, data),
      });

      const assistantMessage: ChatMessage = {
        role: "assistant",
        content: assistantText || "(empty response)",
      };
      sseLine(reply, {
        type: "done",
        messageId,
        assistantMessage,
        ...buildStreamDoneRag(),
      });
      reply.raw.end();
    } catch (err) {
      request.log.error({ err }, "chat stream failed");
      fail(err instanceof Error ? err.message : "stream failed");
    }
  });
}