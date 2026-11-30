import type { Env } from "../env.js";
import { resolveLlmModelId } from "./chat-model-id.js";

/**
 * One tiny chat completion so vLLM runs a full forward pass (CUDA graphs, KV cache, etc.)
 * before the user's first message. `/v1/models` alone does not warm inference.
 */
export async function warmupLlmChat(
  env: Env,
  timeoutMs = 300_000,
): Promise<{ latencyMs: number }> {
  const url = `${env.LLM_URL.replace(/\/$/, "")}/chat/completions`;
  const start = Date.now();
  const { modelId } = await resolveLlmModelId(env);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelId,
      messages: [{ role: "user", content: "Say OK." }],
      max_tokens: 8,
      temperature: 0,
      stream: false,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `warmup HTTP ${res.status}: ${text.slice(0, 300)}`,
    );
  }
  await res.text();
  return { latencyMs: Date.now() - start };
}