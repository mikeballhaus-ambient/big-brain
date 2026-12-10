import fs from "node:fs/promises";
import path from "node:path";
import type { FastifyBaseLogger } from "fastify";
import { OWM_CURRENT_USER_DIVIDER, type ChatMessage } from "@big-brain/shared";
import type { Env } from "../env.js";
import { getEcanEffectiveConfig } from "./ecan-effective.js";
import { estimatePromptTokens } from "./plane-manifest.js";
import type { PromptProjectionMode } from "./ncp-bench.js";
import type { LlmChatMessage } from "../mcp/chat-tool-loop.js";

export function isChatPromptDebugEnabled(env?: Env): boolean {
  if (env) {
    return getEcanEffectiveConfig(env).chatPromptDebug;
  }
  const v = process.env.BB_ECAN_CHAT_PROMPT_DEBUG?.trim().toLowerCase();
  return v === "1" || v === "true";
}

export type ChatPromptDebugMessage = {
  role: string;
  content: string;
  contentChars: number;
  tool_calls?: unknown;
  tool_call_id?: string;
};

function serializeChatMessages(
  messages: ChatMessage[],
): ChatPromptDebugMessage[] {
  return messages.map((m) => ({
    role: m.role,
    content: m.content,
    contentChars: m.content.length,
  }));
}

function serializeLlmMessages(
  messages: LlmChatMessage[],
): ChatPromptDebugMessage[] {
  return messages.map((m) => {
    if (m.role === "tool") {
      return {
        role: m.role,
        content: m.content,
        contentChars: m.content.length,
        tool_call_id: m.tool_call_id,
      };
    }
    if (m.role === "assistant" && "tool_calls" in m && m.tool_calls) {
      return {
        role: m.role,
        content: m.content ?? "",
        contentChars: (m.content ?? "").length,
        tool_calls: m.tool_calls,
      };
    }
    const text = m.content ?? "";
    return {
      role: m.role,
      content: text,
      contentChars: text.length,
    };
  });
}

function tokenStats(messages: ChatPromptDebugMessage[]) {
  const chars = messages.reduce((n, m) => n + m.contentChars, 0);
  return { totalChars: chars, estimatedPromptTokens: estimatePromptTokens(chars) };
}

/** Shape sent to `POST .../chat/completions` (messages + metadata). */
export type LlmCompletionsRequestSnapshot = {
  model: string;
  temperature: number;
  stream: boolean;
  tool_choice?: string;
  toolDefinitionCount: number;
  toolNames?: string[];
  messages: ChatPromptDebugMessage[];
  stats: { totalChars: number; estimatedPromptTokens: number };
  /** Serializable body (tool schemas omitted when huge — see toolNames). */
  requestBody: {
    model: string;
    temperature: number;
    stream: boolean;
    tool_choice?: string;
    messages: Array<{
      role: string;
      content?: string | null;
      tool_calls?: unknown;
      tool_call_id?: string;
    }>;
    tools?: { type: string; function: { name: string } }[];
  };
};

export type ChatPromptDebugComparison = {
  pass1: {
    ecanEstimatedPromptTokens: number;
    baselineEstimatedPromptTokens: number;
    deltaTokens: number;
    savingsPercent: number | null;
  };
  toolLoop?: {
    roundCount: number;
    toolResultOffloadCount: number;
    cumulativeEcanEstimatedPromptTokens: number;
    cumulativeBaselineEstimatedPromptTokens: number;
    cumulativeDeltaTokens: number;
    cumulativeSavingsPercent: number | null;
    roundFiles: string[];
  };
};

export type ChatPromptDebugTurnRecord = {
  turnId: string;
  loggedAt: string;
  ecanSessionId?: string;
  promptProjection: PromptProjectionMode;
  ncpBenchArm?: string;
  lastUserPreview: string;
  architectureNotes: {
    clientHistory: string;
    owmProjection: string;
    counterfactualBaseline: string;
    logging: string;
  };
  /** Browser session as received (user + public assistant). */
  originalClientSession: {
    messages: ChatPromptDebugMessage[];
    plainTextTranscript: string;
    stats: { totalChars: number; estimatedPromptTokens: number };
  };
  clientMessages: ChatPromptDebugMessage[];
  projectedClientMessages: ChatPromptDebugMessage[];
  /** ECAN path: full request body pass 1 (what the API sends to the LLM). */
  ecanLlmRequestPass1: LlmCompletionsRequestSnapshot;
  /** Baseline: same system + tools, full client transcript on pass 1. */
  baselineLlmRequestPass1: LlmCompletionsRequestSnapshot;
  /** @deprecated use ecanLlmRequestPass1 */
  actualFirstLlmCall: {
    messages: ChatPromptDebugMessage[];
    messageCount: number;
    stats: { totalChars: number; estimatedPromptTokens: number };
  };
  /** @deprecated use baselineLlmRequestPass1 */
  counterfactualFullHistory: {
    messages: ChatPromptDebugMessage[];
    messageCount: number;
    stats: { totalChars: number; estimatedPromptTokens: number };
  };
  comparison: ChatPromptDebugComparison;
  owmBlockExtract?: {
    fullUserMessageChars: number;
    owmSectionChars: number;
    currentUserSectionChars: number;
    owmSection: string;
    currentUserSection: string;
  };
  toolLoopRounds?: Array<{
    round: number;
    phase: "initial" | "after_tools";
    messages: ChatPromptDebugMessage[];
    stats: { totalChars: number; estimatedPromptTokens: number };
  }>;
};

const OWM_SPLIT = OWM_CURRENT_USER_DIVIDER;

function buildPlainTextTranscript(messages: ChatPromptDebugMessage[]): string {
  return messages
    .map((m) => {
      const head = `[${m.role.toUpperCase()}] (${m.contentChars} chars)`;
      return `${head}\n${m.content}`;
    })
    .join("\n\n---\n\n");
}

function savingsPercent(ecan: number, baseline: number): number | null {
  if (baseline <= 0 || ecan >= baseline) return null;
  return Math.min(99, Math.round((1 - ecan / baseline) * 100));
}

function buildLlmRequestSnapshot(input: {
  modelId: string;
  temperature: number;
  messages: LlmChatMessage[];
  toolNames?: string[];
}): LlmCompletionsRequestSnapshot {
  const serialized = serializeLlmMessages(input.messages);
  const stats = tokenStats(serialized);
  const toolNames = input.toolNames;
  const requestBody: LlmCompletionsRequestSnapshot["requestBody"] = {
    model: input.modelId,
    temperature: input.temperature,
    stream: false,
    messages: serialized.map((m) => ({
      role: m.role,
      content: m.content,
      ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}),
      ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
    })),
  };
  if (toolNames && toolNames.length > 0) {
    requestBody.tool_choice = "auto";
    requestBody.tools = toolNames.map((name) => ({
      type: "function",
      function: { name },
    }));
  }
  return {
    model: input.modelId,
    temperature: input.temperature,
    stream: false,
    tool_choice: toolNames?.length ? "auto" : undefined,
    toolDefinitionCount: toolNames?.length ?? 0,
    toolNames,
    messages: serialized,
    stats,
    requestBody,
  };
}

function tryExtractOwmFromProjected(
  projected: ChatMessage[],
): ChatPromptDebugTurnRecord["owmBlockExtract"] | undefined {
  const users = projected.filter((m) => m.role === "user");
  if (users.length !== 1) return undefined;
  const content = users[0]!.content;
  const idx = content.indexOf(OWM_SPLIT);
  if (idx < 0) {
    return {
      fullUserMessageChars: content.length,
      owmSectionChars: content.length,
      currentUserSectionChars: 0,
      owmSection: content,
      currentUserSection: "",
    };
  }
  const owmSection = content.slice(0, idx);
  const currentUserSection = content.slice(idx + OWM_SPLIT.length);
  return {
    fullUserMessageChars: content.length,
    owmSectionChars: owmSection.length,
    currentUserSectionChars: currentUserSection.length,
    owmSection,
    currentUserSection,
  };
}

function debugDir(env: Env, ecanSessionId?: string): string {
  return path.join(
    env.DATA_DIR,
    "ecan-chat-prompt-debug",
    sanitizePathSegment(ecanSessionId ?? "no-session"),
  );
}

export function buildPromptDebugPayload(input: {
  turnId: string;
  ecanSessionId?: string;
  promptProjection: PromptProjectionMode;
  ncpBenchArm?: string;
  lastUserPreview: string;
  clientMessages: ChatMessage[];
  projectedClientMessages: ChatMessage[];
  actualLlmMessages: ChatMessage[];
  counterfactualLlmMessages: ChatMessage[];
  modelId: string;
  temperature: number;
  toolNames?: string[];
}): Omit<
  ChatPromptDebugTurnRecord,
  "loggedAt" | "architectureNotes" | "owmBlockExtract"
> {
  const clientSer = serializeChatMessages(input.clientMessages);
  const actualSer = serializeChatMessages(input.actualLlmMessages);
  const cfSer = serializeChatMessages(input.counterfactualLlmMessages);
  const toLlm = (msgs: ChatMessage[]): LlmChatMessage[] =>
    msgs.map((m) => ({ role: m.role as "system" | "user", content: m.content }));
  const ecanPass1 = buildLlmRequestSnapshot({
    modelId: input.modelId,
    temperature: input.temperature,
    messages: toLlm(input.actualLlmMessages),
    toolNames: input.toolNames,
  });
  const baselinePass1 = buildLlmRequestSnapshot({
    modelId: input.modelId,
    temperature: input.temperature,
    messages: toLlm(input.counterfactualLlmMessages),
    toolNames: input.toolNames,
  });
  const pass1Ecan = ecanPass1.stats.estimatedPromptTokens;
  const pass1Base = baselinePass1.stats.estimatedPromptTokens;
  return {
    turnId: input.turnId,
    ecanSessionId: input.ecanSessionId,
    promptProjection: input.promptProjection,
    ncpBenchArm: input.ncpBenchArm,
    lastUserPreview: input.lastUserPreview.slice(0, 500),
    originalClientSession: {
      messages: clientSer,
      plainTextTranscript: buildPlainTextTranscript(clientSer),
      stats: tokenStats(clientSer),
    },
    clientMessages: clientSer,
    projectedClientMessages: serializeChatMessages(input.projectedClientMessages),
    ecanLlmRequestPass1: ecanPass1,
    baselineLlmRequestPass1: baselinePass1,
    actualFirstLlmCall: {
      messages: actualSer,
      messageCount: actualSer.length,
      stats: tokenStats(actualSer),
    },
    counterfactualFullHistory: {
      messages: cfSer,
      messageCount: cfSer.length,
      stats: tokenStats(cfSer),
    },
    comparison: {
      pass1: {
        ecanEstimatedPromptTokens: pass1Ecan,
        baselineEstimatedPromptTokens: pass1Base,
        deltaTokens: pass1Base - pass1Ecan,
        savingsPercent: savingsPercent(pass1Ecan, pass1Base),
      },
    },
  };
}

export async function writeChatPromptDebugTurn(
  env: Env,
  record: Omit<ChatPromptDebugTurnRecord, "loggedAt" | "architectureNotes"> & {
    promptProjection: PromptProjectionMode;
  },
  log?: FastifyBaseLogger,
): Promise<string> {
  const dir = debugDir(env, record.ecanSessionId);
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${record.turnId}.json`);
  const full: ChatPromptDebugTurnRecord = {
    ...record,
    loggedAt: new Date().toISOString(),
    architectureNotes: {
      clientHistory:
        "Browser sends user + assistant rows; assistant content is public reply only (in-band episodic stripped before persist and before send). Episodic text lives in planeManifest / Dexie, not in messages[].",
      owmProjection:
        "When promptProjection is owm: API drops all client user/assistant turns and sends system + one user message = OWM checkpoint block + neural memory hints + current user. Prior assistant bubbles are not sent.",
      counterfactualBaseline:
        "baselineLlmRequestPass1 is what pass-1 prefill would be with the same system + tools but full clientMessages (naive chat). Compare to ecanLlmRequestPass1.",
      logging:
        "ecanLlmRequestPass1.requestBody and baselineLlmRequestPass1.requestBody are the chat/completions JSON bodies (tool schemas summarized as names in sibling fields). Tool-loop rounds write separate files per LLM call.",
    },
    owmBlockExtract:
      record.promptProjection === "owm"
        ? tryExtractOwmFromProjected(
            record.projectedClientMessages.map((m) => ({
              role: m.role as ChatMessage["role"],
              content: m.content,
            })),
          )
        : undefined,
  };
  await fs.writeFile(file, JSON.stringify(full, null, 2), "utf8");

  const ecanBodyFile = path.join(dir, `${record.turnId}-ecan-pass1-request.json`);
  const baseBodyFile = path.join(
    dir,
    `${record.turnId}-baseline-pass1-request.json`,
  );
  await fs.writeFile(
    ecanBodyFile,
    JSON.stringify(full.ecanLlmRequestPass1.requestBody, null, 2),
    "utf8",
  );
  await fs.writeFile(
    baseBodyFile,
    JSON.stringify(full.baselineLlmRequestPass1.requestBody, null, 2),
    "utf8",
  );

  if (log) {
    logEcanPromptDebugSummary(log, file, full);
  }

  return file;
}

export function logEcanPromptDebugSummary(
  log: FastifyBaseLogger,
  file: string,
  record: Pick<
    ChatPromptDebugTurnRecord,
    "turnId" | "ecanSessionId" | "comparison" | "owmBlockExtract"
  >,
): void {
  const p1 = record.comparison.pass1;
  const tl = record.comparison.toolLoop;
  log.info(
    {
      file,
      turnId: record.turnId,
      ecanSessionId: record.ecanSessionId,
      pass1EcanTokens: p1.ecanEstimatedPromptTokens,
      pass1BaselineTokens: p1.baselineEstimatedPromptTokens,
      pass1DeltaTokens: p1.deltaTokens,
      pass1SavingsPercent: p1.savingsPercent,
      owmSectionChars: record.owmBlockExtract?.owmSectionChars,
      ...(tl
        ? {
            toolRounds: tl.roundCount,
            cumulativeEcanTokens: tl.cumulativeEcanEstimatedPromptTokens,
            cumulativeBaselineTokens:
              tl.cumulativeBaselineEstimatedPromptTokens,
            cumulativeSavingsPercent: tl.cumulativeSavingsPercent,
            toolOffloads: tl.toolResultOffloadCount,
          }
        : {}),
    },
    "ecan prompt debug: ECAN vs baseline request logged",
  );
}

export async function finalizeChatPromptDebugTurn(
  env: Env,
  input: {
    ecanSessionId?: string;
    turnId: string;
    toolRoundCount: number;
    toolResultOffloadCount: number;
    llmPrefillTokensActualSum: number;
    llmPrefillTokensHypotheticalSum: number;
  },
): Promise<void> {
  if (!isChatPromptDebugEnabled(env)) return;
  const dir = debugDir(env, input.ecanSessionId);
  const file = path.join(dir, `${input.turnId}.json`);
  let raw: string;
  try {
    raw = await fs.readFile(file, "utf8");
  } catch {
    return;
  }
  let record: ChatPromptDebugTurnRecord;
  try {
    record = JSON.parse(raw) as ChatPromptDebugTurnRecord;
  } catch {
    return;
  }

  const roundFiles: string[] = [];
  try {
    const names = await fs.readdir(dir);
    for (const name of names) {
      if (
        name.startsWith(`${input.turnId}-tool-round-`) &&
        name.endsWith(".json")
      ) {
        roundFiles.push(path.join(dir, name));
      }
    }
    roundFiles.sort();
  } catch {
    /* ignore */
  }

  const cumulativeEcan = input.llmPrefillTokensActualSum;
  const cumulativeBase = input.llmPrefillTokensHypotheticalSum;
  record.comparison = {
    ...record.comparison,
    toolLoop:
      input.toolRoundCount > 0
        ? {
            roundCount: input.toolRoundCount,
            toolResultOffloadCount: input.toolResultOffloadCount,
            cumulativeEcanEstimatedPromptTokens: cumulativeEcan,
            cumulativeBaselineEstimatedPromptTokens: cumulativeBase,
            cumulativeDeltaTokens: cumulativeBase - cumulativeEcan,
            cumulativeSavingsPercent: savingsPercent(cumulativeEcan, cumulativeBase),
            roundFiles,
          }
        : record.comparison.toolLoop,
  };
  await fs.writeFile(file, JSON.stringify(record, null, 2), "utf8");
}

export async function appendChatPromptDebugToolRound(
  env: Env,
  input: {
    ecanSessionId?: string;
    turnId: string;
    round: number;
    phase: "initial" | "after_tools";
    messages: LlmChatMessage[];
    baselineMessages?: LlmChatMessage[];
    modelId?: string;
    temperature?: number;
    toolNames?: string[];
  },
): Promise<string> {
  const dir = debugDir(env, input.ecanSessionId);
  await fs.mkdir(dir, { recursive: true });
  const serialized = serializeLlmMessages(input.messages);
  const file = path.join(
    dir,
    `${input.turnId}-tool-round-${input.round}-${input.phase}.json`,
  );
  const ecanRequest =
    input.modelId != null
      ? buildLlmRequestSnapshot({
          modelId: input.modelId,
          temperature: input.temperature ?? 0.7,
          messages: input.messages,
          toolNames: input.toolNames,
        })
      : undefined;
  const baselineRequest =
    input.baselineMessages &&
    input.modelId != null
      ? buildLlmRequestSnapshot({
          modelId: input.modelId,
          temperature: input.temperature ?? 0.7,
          messages: input.baselineMessages,
          toolNames: input.toolNames,
        })
      : undefined;
  const payload = {
    turnId: input.turnId,
    loggedAt: new Date().toISOString(),
    round: input.round,
    phase: input.phase,
    ecanLlmRequest: ecanRequest,
    baselineEquivalentRequest: baselineRequest,
    messages: serialized,
    stats: tokenStats(serialized),
  };
  await fs.writeFile(file, JSON.stringify(payload, null, 2), "utf8");
  return file;
}

function sanitizePathSegment(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 128);
}

const PROMPT_DEBUG_READ_MAX = 2_000_000;

export async function readChatPromptDebugTurn(input: {
  env: Env;
  ecanSessionId: string;
  turnId: string;
  maxChars?: number;
}): Promise<{
  text: string;
  truncated: boolean;
  owmSection?: string;
  projectedUserMessages?: string[];
} | null> {
  const max = input.maxChars ?? PROMPT_DEBUG_READ_MAX;
  const file = path.join(
    debugDir(input.env, input.ecanSessionId),
    `${sanitizePathSegment(input.turnId)}.json`,
  );
  try {
    let text = await fs.readFile(file, "utf8");
    let truncated = false;
    if (text.length > max) {
      text = text.slice(0, max);
      truncated = true;
    }
    let owmSection: string | undefined;
    let projectedUserMessages: string[] | undefined;
    try {
      const parsed = JSON.parse(text) as {
        owmBlockExtract?: { owmSection?: string };
        projectedClientMessages?: Array<{ role?: string; content?: string }>;
        ecanLlmRequestPass1?: {
          messages?: Array<{ role?: string; content?: string }>;
        };
      };
      if (typeof parsed.owmBlockExtract?.owmSection === "string") {
        owmSection = parsed.owmBlockExtract.owmSection;
      }
      const users = (
        parsed.ecanLlmRequestPass1?.messages ??
        parsed.projectedClientMessages ??
        []
      )
        .filter((m) => m?.role === "user" && typeof m.content === "string")
        .map((m) => String(m.content).trim())
        .filter(Boolean);
      if (users.length) projectedUserMessages = users;
      if (!owmSection && users.length === 1) {
        const content = users[0]!;
        const idx = content.indexOf(OWM_SPLIT);
        owmSection = idx >= 0 ? content.slice(0, idx) : content;
      }
    } catch {
      /* raw text only */
    }
    return { text, truncated, owmSection, projectedUserMessages };
  } catch {
    return null;
  }
}