import { buildVoiceSystemPrompt } from "@big-brain/shared";
import type { Env } from "../env.js";
import { getCompanionBaseSystemPrompt } from "./resolve-chat-system-prompt.js";
import { getCompanion } from "../companion-store.js";
import { LlmRequestError, openAiChatCompletion } from "../llm/openai-chat.js";

type ChatMessage = { role: string; content: string };

export class VoiceCopilotError extends Error {
  constructor(
    message: string,
    readonly statusCode = 503,
  ) {
    super(message);
    this.name = "VoiceCopilotError";
  }
}

function mapLlmError(err: unknown): never {
  if (err instanceof LlmRequestError) {
    throw new VoiceCopilotError(err.message, err.statusCode);
  }
  throw err;
}

async function chatCompletion(
  env: Env,
  system: string,
  user: string,
  options: { temperature: number; maxOutputTokens: number },
): Promise<string> {
  try {
    return await openAiChatCompletion(
      env,
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { temperature: options.temperature, maxOutputTokens: options.maxOutputTokens },
    );
  } catch (e) {
    mapLlmError(e);
  }
}

function stripCodeFence(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return (fenced?.[1] ?? text).trim();
}

export async function improveVoiceDescription(
  env: Env,
  raw: string,
): Promise<string> {
  const system = `You help users describe a custom "voice" for a chat assistant before fine-tuning.
Rewrite their draft into a clear, specific description (2–4 short paragraphs).
Cover: tone, pacing, vocabulary, how they handle uncertainty, warmth vs formality, and any habits to avoid.
Do not use bullet lists unless the user did. Output plain text only — no JSON, no markdown headings.`;

  const improved = await chatCompletion(env, system, raw.trim(), {
    temperature: 0.35,
    maxOutputTokens: 700,
  });
  return improved.trim();
}

function trainingSystemPrompt(env: Env, voiceDescription: string): string {
  return buildVoiceSystemPrompt(
    getCompanionBaseSystemPrompt(env),
    voiceDescription,
  );
}

type UserAssistantPair = { user: string; assistant: string };

function isUserAssistantPair(row: unknown): row is UserAssistantPair {
  if (!row || typeof row !== "object") return false;
  const o = row as Record<string, unknown>;
  return typeof o.user === "string" && typeof o.assistant === "string" &&
    o.user.trim().length > 0 && o.assistant.trim().length > 0;
}

/** Recover objects from a truncated or messy JSON array. */
function parseUserAssistantPairs(content: string): UserAssistantPair[] {
  const body = stripCodeFence(content);
  const startArr = body.indexOf("[");
  const endArr = body.lastIndexOf("]");
  if (startArr >= 0 && endArr > startArr) {
    const slice = body.slice(startArr, endArr + 1);
    try {
      const parsed = JSON.parse(slice) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter(isUserAssistantPair);
      }
    } catch {
      const repaired = `${slice.replace(/,\s*]/, "]")}`;
      try {
        const parsed = JSON.parse(repaired) as unknown;
        if (Array.isArray(parsed)) return parsed.filter(isUserAssistantPair);
      } catch {
        /* scan objects */
      }
    }
  }

  const pairs: UserAssistantPair[] = [];
  const objRe = /\{[^{}]*"user"\s*:\s*"([^"]*)"[^{}]*"assistant"\s*:\s*"([^"]*)"[^{}]*\}/g;
  let m: RegExpExecArray | null;
  while ((m = objRe.exec(body)) !== null) {
    const user = m[1]!.replace(/\\"/g, '"').replace(/\\n/g, "\n");
    const assistant = m[2]!.replace(/\\"/g, '"').replace(/\\n/g, "\n");
    if (user.trim() && assistant.trim()) pairs.push({ user, assistant });
  }

  if (pairs.length > 0) return pairs;

  for (const line of body.split("\n")) {
    const t = line.trim();
    if (!t.startsWith("{")) continue;
    try {
      const row = JSON.parse(t) as unknown;
      if (isUserAssistantPair(row)) pairs.push(row);
    } catch {
      /* skip */
    }
  }
  return pairs;
}

function pairsToRows(
  pairs: UserAssistantPair[],
  systemPrompt: string,
): { messages: ChatMessage[] }[] {
  return pairs.map((p) => ({
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: p.user.trim() },
      { role: "assistant", content: p.assistant.trim() },
    ],
  }));
}

function dedupePairs(pairs: UserAssistantPair[]): UserAssistantPair[] {
  const seen = new Set<string>();
  const out: UserAssistantPair[] = [];
  for (const p of pairs) {
    const key = `${p.user.trim().toLowerCase()}|${p.assistant.slice(0, 80).toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

async function generateUserAssistantBatch(
  env: Env,
  voiceDescription: string,
  count: number,
  topicHint: string,
): Promise<UserAssistantPair[]> {
  const system = `You write supervised fine-tuning dialogues for a chat assistant's tone and personality.
Output ONLY a JSON array. Each element must be: {"user":"...","assistant":"..."}.
Rules:
- Exactly ${count} objects in the array. No prose before or after. No markdown fences.
- "user" is a realistic message; "assistant" embodies the voice description.
- Do NOT include a system message — only user and assistant strings.
- Assistant replies: natural short paragraphs (1–4 sentences), in character.
- ${topicHint}`;

  const user = `Voice description:\n${voiceDescription.trim()}`;

  const content = await chatCompletion(env, system, user, {
    temperature: 0.5,
    maxOutputTokens: 1800,
  });

  return parseUserAssistantPairs(content);
}

const MIN_DATASET_EXAMPLES = 3;

export type VoiceDatasetProgress = {
  phase: "batch1" | "batch2" | "inject";
  message: string;
};

export async function generateVoiceDatasetRows(
  env: Env,
  voiceDescription: string,
  onProgress?: (update: VoiceDatasetProgress) => void,
): Promise<{ messages: ChatMessage[] }[]> {
  const systemPrompt = trainingSystemPrompt(env, voiceDescription);

  onProgress?.({
    phase: "batch1",
    message: "Asking the model for the first batch of dialogues (about 4)…",
  });
  const batchA = await generateUserAssistantBatch(
    env,
    voiceDescription,
    4,
    "Topics: greeting, practical how-to, gentle disagreement.",
  );
  let pairs = dedupePairs(batchA);

  if (pairs.length < MIN_DATASET_EXAMPLES) {
    onProgress?.({
      phase: "batch2",
      message: "Requesting a few more examples to round out the set…",
    });
    const batchB = await generateUserAssistantBatch(
      env,
      voiceDescription,
      3,
      "Topics: admitting limits, small talk, explaining a concept simply.",
    );
    pairs = dedupePairs([...pairs, ...batchB]);
  } else if (pairs.length < 6) {
    onProgress?.({
      phase: "batch2",
      message: "Adding a second batch for more variety…",
    });
    const batchB = await generateUserAssistantBatch(
      env,
      voiceDescription,
      3,
      "Topics: admitting limits, small talk, explaining a concept simply.",
    );
    pairs = dedupePairs([...pairs, ...batchB]);
  }

  if (pairs.length < MIN_DATASET_EXAMPLES) {
    throw new VoiceCopilotError(
      `Only got ${pairs.length} usable example(s) from the model. Shorten the description, click again, or switch to a larger chat model under Settings → Runtime.`,
    );
  }

  onProgress?.({
    phase: "inject",
    message: `Attaching instructions to ${pairs.length} examples…`,
  });
  return pairsToRows(pairs, systemPrompt);
}

export function rowsToJsonl(rows: { messages: ChatMessage[] }[]): string {
  return `${rows.map((r) => JSON.stringify(r)).join("\n")}\n`;
}