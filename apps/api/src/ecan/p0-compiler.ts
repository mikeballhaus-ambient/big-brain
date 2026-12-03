import {
  CompetenceProgramSchema,
  inferCompetenceIntentFromScope,
  type CompetenceProgram,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { openAiChatCompletion, LlmRequestError } from "../llm/openai-chat.js";

function extractJsonObject(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = (fenced?.[1] ?? text).trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error("No JSON object in compiler output");
  }
  return JSON.parse(raw.slice(start, end + 1));
}

function clampProgram(
  draft: CompetenceProgram,
  allowedDatasetIds: string[],
  allowedMcpServerIds: string[],
  ecanSessionId: string | undefined,
  scope: {
    useRag: boolean;
    toolsActive: boolean;
  },
): CompetenceProgram {
  const allowedDs = new Set(allowedDatasetIds);
  const allowedMcp = new Set(allowedMcpServerIds);
  const datasetIds = draft.retrieve.datasetIds.filter((id) => allowedDs.has(id));
  const mcpServerIds = draft.tools.mcpServerIds.filter((id) => allowedMcp.has(id));
  const retrieveEnabled =
    draft.retrieve.enabled && datasetIds.length > 0 && draft.retrieve.queries.length > 0;
  const toolsEnabled =
    draft.tools.enabled && mcpServerIds.length > 0;

  return {
    version: 1,
    intent: inferCompetenceIntentFromScope({
      useRag: scope.useRag,
      datasetIdsInScope: allowedDatasetIds,
      toolsActive: scope.toolsActive,
      mcpServerIdsInScope: allowedMcpServerIds,
    }),
    retrieve: {
      enabled: retrieveEnabled,
      datasetIds: retrieveEnabled ? datasetIds : [],
      queries: retrieveEnabled
        ? draft.retrieve.queries.slice(0, 8).map((q) => q.trim()).filter(Boolean)
        : [],
      k: Math.min(50, Math.max(1, draft.retrieve.k || 5)),
      focusDatasetIds: draft.retrieve.focusDatasetIds?.filter((id) =>
        allowedDs.has(id),
      ),
    },
    tools: {
      enabled: toolsEnabled,
      mcpServerIds: toolsEnabled ? mcpServerIds : [],
    },
    memory: {
      sessionId: ecanSessionId,
      readKeys: ecanSessionId ? ["session", "checkpoint"] : [],
      writeKeys: ecanSessionId ? ["checkpoint"] : [],
    },
    compiler: "p0",
  };
}

const P0_COMPILER_SYSTEM = `You plan how one chat turn should use retrieval and tools.
Output a single JSON object only (no markdown) matching this shape:
{
  "version": 1,
  "retrieve": { "enabled": boolean, "datasetIds": string[], "queries": string[], "k": number, "focusDatasetIds"?: string[] },
  "tools": { "enabled": boolean, "mcpServerIds": string[] },
  "memory": { "sessionId"?: string, "readKeys": string[], "writeKeys": string[] }
}
Rules:
- Use only datasetIds and mcpServerIds from the allowlists provided in the user message.
- Prefer retrieve when the user asks about documents or facts; enable tools when the user needs live data or actions.
- Do not invent UUIDs outside the allowlists.
- Do not output "intent"; the host sets intent from the tab's Knowledge and MCP scope.`;

export async function compileCompetenceProgramP0(input: {
  env: Env;
  lastUser: string;
  allowedDatasetIds: string[];
  allowedMcpServerIds: string[];
  ragTopK: number;
  ecanSessionId?: string;
  useRag: boolean;
  toolsActive: boolean;
}): Promise<CompetenceProgram | undefined> {
  if (!input.lastUser.trim()) return undefined;

  const userPayload = {
    userMessage: input.lastUser.trim(),
    allowlistedDatasetIds: input.allowedDatasetIds,
    allowlistedMcpServerIds: input.allowedMcpServerIds,
    hints: {
      useRagRequested: input.useRag,
      toolsRequested: input.toolsActive,
      defaultK: input.ragTopK,
      ecanSessionId: input.ecanSessionId,
    },
  };

  try {
    const raw = await openAiChatCompletion(
      input.env,
      [
        { role: "system", content: P0_COMPILER_SYSTEM },
        {
          role: "user",
          content: JSON.stringify(userPayload),
        },
      ],
      { temperature: 0.1, maxOutputTokens: 800 },
    );
    const parsed = extractJsonObject(raw) as Record<string, unknown>;
    const partial = {
      version: 1 as const,
      intent: "answer" as const,
      retrieve: (parsed.retrieve as CompetenceProgram["retrieve"]) ?? {
        enabled: false,
        datasetIds: [],
        queries: [],
        k: input.ragTopK,
      },
      tools: (parsed.tools as CompetenceProgram["tools"]) ?? {
        enabled: false,
        mcpServerIds: [],
      },
      memory:
        (parsed.memory as CompetenceProgram["memory"]) ?? {
          sessionId: input.ecanSessionId,
          readKeys: [],
          writeKeys: [],
        },
      compiler: "p0" as const,
    };
    const clamped = clampProgram(
      partial,
      input.allowedDatasetIds,
      input.allowedMcpServerIds,
      input.ecanSessionId,
      { useRag: input.useRag, toolsActive: input.toolsActive },
    );
    return CompetenceProgramSchema.parse(clamped);
  } catch (err) {
    if (err instanceof LlmRequestError) throw err;
    return undefined;
  }
}