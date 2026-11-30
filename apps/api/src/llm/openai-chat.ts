import type { Env } from "../env.js";
import { getRuntimeConfig } from "../runtime-config-store.js";
import { preferredLlmModelId, resolveLlmModelId } from "./chat-model-id.js";

export class LlmRequestError extends Error {
  constructor(
    message: string,
    readonly statusCode = 503,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "LlmRequestError";
  }
}

/** Reserve prompt space when `runtime.chatMaxTokens` tracks the model context window. */
function capMaxOutputTokens(chatMaxTokens: number, wanted: number): number {
  const headroom = 1024;
  return Math.min(wanted, Math.max(256, chatMaxTokens - headroom));
}

export async function openAiChatCompletion(
  env: Env,
  messages: Array<{ role: string; content: string }>,
  options: { temperature: number; maxOutputTokens: number },
): Promise<string> {
  const runtime = getRuntimeConfig(env);
  const max_tokens = capMaxOutputTokens(runtime.chatMaxTokens, options.maxOutputTokens);
  const resolved = await resolveLlmModelId(env);

  let res: Response;
  try {
    res = await fetch(`${env.LLM_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: resolved.modelId,
        messages,
        temperature: options.temperature,
        max_tokens,
      }),
      signal: AbortSignal.timeout(300_000),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new LlmRequestError(
        "The language model took too long to respond. Try again or shorten the voice description.",
      );
    }
    throw new LlmRequestError(
      "Could not reach the language model from the API. Restart npm run dev, then check Settings → Runtime.",
      502,
    );
  }

  const raw = await res.text();
  if (!res.ok) {
    let llmMsg = raw.slice(0, 500);
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string } };
      if (parsed.error?.message) llmMsg = parsed.error.message;
    } catch {
      /* plain text */
    }

    if (res.status === 404) {
      const hint = resolved.fallbackFrom
        ? `Configured model “${preferredLlmModelId(env)}” is not loaded; tried “${resolved.modelId}”. Restart LLM from Agent after saving Personality, or use Default model voice.`
        : `Model “${resolved.modelId}” is not loaded. Restart the language model under Settings → Runtime.`;
      throw new LlmRequestError(hint, 502, llmMsg);
    }
    if (res.status === 400 && /max_tokens|context length|too large/i.test(llmMsg)) {
      throw new LlmRequestError(
        `This chat turn is larger than the model context (${runtime.chatMaxTokens} tokens). ` +
          "Start a new chat, detach a dataset, or raise `BB_VLLM_MAX_MODEL_LEN` in `runtime/compose/.env` " +
          "and restart the LLM (Settings → Runtime). On 16 GB GPUs you can try 8192 with `BB_VLLM_GPU_MEM_UTIL=0.65`.",
        400,
        llmMsg,
      );
    }

    throw new LlmRequestError(
      "The language model returned an error. See Settings → Runtime if chat also fails.",
      res.status >= 500 ? 502 : 400,
      llmMsg,
    );
  }

  let json: { choices?: { message?: { content?: string } }[] };
  try {
    json = JSON.parse(raw) as typeof json;
  } catch {
    throw new LlmRequestError("The language model returned an invalid response.", 502);
  }

  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new LlmRequestError("The language model returned an empty reply. Try again.", 502);
  }
  return content;
}