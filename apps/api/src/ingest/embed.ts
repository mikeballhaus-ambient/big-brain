import type { Env } from "../env.js";
import { loadModelManifest } from "../manifest/load-model-manifest.js";
import { parseOpenAiEmbeddingsResponse } from "./embed-parse.js";
import { embedTextsLocal } from "./local-embed.js";

/** Cached after first probe — chat-only vLLM usually cannot embed. */
let llmEmbeddingsAvailable: boolean | undefined;

function useLocalEmbed(env: Env): boolean {
  if (env.RAG_EMBED_LOCAL === true) return true;
  const v = process.env.RAG_EMBED_LOCAL?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

async function embedViaLlm(env: Env, texts: string[]): Promise<number[][]> {
  const manifest = loadModelManifest();
  const model = manifest.embed.llmModelId;
  const base = env.EMBED_URL.replace(/\/$/, "");
  const res = await fetch(`${base}/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, input: texts }),
  });
  const rawText = await res.text();
  if (!res.ok) {
    throw new Error(
      `LLM embeddings HTTP ${res.status}: ${rawText.slice(0, 240)}`,
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(rawText) as unknown;
  } catch {
    throw new Error(
      `LLM embeddings: non-JSON body: ${rawText.slice(0, 120)}`,
    );
  }
  return parseOpenAiEmbeddingsResponse(json);
}

async function probeLlmEmbeddings(env: Env): Promise<boolean> {
  if (useLocalEmbed(env)) return false;
  if (llmEmbeddingsAvailable !== undefined) return llmEmbeddingsAvailable;
  try {
    await embedViaLlm(env, ["embed probe"]);
    llmEmbeddingsAvailable = true;
  } catch {
    llmEmbeddingsAvailable = false;
  }
  return llmEmbeddingsAvailable;
}

export async function embedTexts(env: Env, texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  if (await probeLlmEmbeddings(env)) {
    try {
      return await embedViaLlm(env, texts);
    } catch {
      llmEmbeddingsAvailable = false;
    }
  }

  return embedTextsLocal(texts);
}
