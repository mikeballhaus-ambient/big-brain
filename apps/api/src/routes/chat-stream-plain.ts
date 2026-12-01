import { randomUUID } from "node:crypto";
import type { ChatMessage, RagHit } from "@big-brain/shared";
import { publicAssistantPrefixWhileStreaming } from "@big-brain/shared";
import type { Env } from "../env.js";
import { withLlmChatSlot } from "../llm/chat-serial-queue.js";

type SseWriter = (data: unknown) => void;

export async function streamPlainLlmChat(params: {
  env: Env;
  modelId: string;
  llmMessages: ChatMessage[];
  temperature: number;
  ragHits: RagHit[];
  write: SseWriter;
  stripEcanEpisodicFromStream?: boolean;
}): Promise<{ assistantText: string; messageId: string }> {
  return withLlmChatSlot(async () => {
  const upstream = await fetch(
    `${params.env.LLM_URL.replace(/\/$/, "")}/chat/completions`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: params.modelId,
        messages: params.llmMessages,
        stream: true,
        temperature: params.temperature,
      }),
    },
  );

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    throw new Error(`LLM error ${upstream.status}: ${text.slice(0, 500)}`);
  }

  if (params.ragHits.length > 0) {
    params.write({ type: "rag_hits", hits: params.ragHits });
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let assistantText = "";
  let emittedPublicLen = 0;
  const messageId = randomUUID();

  for await (const chunk of upstream.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === "[DONE]") continue;

      let json: { choices?: { delta?: { content?: string } }[] };
      try {
        json = JSON.parse(payload) as typeof json;
      } catch {
        continue;
      }

      const delta = json.choices?.[0]?.delta?.content;
      if (typeof delta === "string" && delta.length > 0) {
        assistantText += delta;
        if (params.stripEcanEpisodicFromStream) {
          const pub = publicAssistantPrefixWhileStreaming(assistantText);
          const next = pub.slice(emittedPublicLen);
          emittedPublicLen = pub.length;
          if (next.length > 0) {
            params.write({ type: "token", delta: next });
          }
        } else {
          params.write({ type: "token", delta });
        }
      }
    }
  }

  return { assistantText, messageId };
  });
}