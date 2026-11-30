import type { Env } from "../env.js";
import {
  IngestSuggestResponseSchema,
  type IngestSuggestResponse,
} from "@big-brain/shared";
import { getRuntimeConfig } from "../runtime-config-store.js";
import { getSourceById, getSourceExtractStorageKey } from "../db/sources.js";
import { readExtractArtifact } from "../lib/blobs.js";

const SAMPLE_CHARS = 6000;

function suggestHeuristic(text: string): IngestSuggestResponse {
  const headings = (text.match(/^#{1,3}\s+/gm) ?? []).length;
  const lines = text.split("\n").filter((l) => l.trim()).length;
  const avgLine =
    lines > 0 ? text.length / lines : text.length;
  const warnings: string[] = [];

  if (text.length < 400) {
    warnings.push("Very short extract — a single chunk is likely enough.");
  }

  if (headings >= 3) {
    return IngestSuggestResponseSchema.parse({
      contentType: "prose",
      chunking: {
        strategy: "paragraph",
        maxChars: 1500,
        overlapChars: 200,
      },
      rationale:
        "Detected markdown-style headings — slightly larger chunks with more overlap preserve section context.",
      warnings,
      source: "heuristic",
    });
  }

  if (avgLine < 80 && lines > 40) {
    return IngestSuggestResponseSchema.parse({
      contentType: "mixed",
      chunking: {
        strategy: "fixed",
        maxChars: 900,
        overlapChars: 120,
      },
      rationale:
        "Many short lines — smaller fixed chunks may keep list-like content readable in retrieval.",
      warnings,
      source: "heuristic",
    });
  }

  return IngestSuggestResponseSchema.parse({
    contentType: "prose",
    chunking: {
      strategy: "paragraph",
      maxChars: 1200,
      overlapChars: 150,
    },
    rationale: "General prose — default chunk size is a balanced starting point.",
    warnings,
    source: "heuristic",
  });
}

async function suggestWithModel(
  env: Env,
  sample: string,
): Promise<IngestSuggestResponse | null> {
  const runtime = getRuntimeConfig(env);
  const system = `You suggest parse settings for RAG chunking. Reply with JSON only:
{"contentType":"prose|table|mixed|qa","chunking":{"strategy":"fixed|semantic|paragraph","maxChars":number,"overlapChars":number},"rationale":"string","warnings":["string"]}`;

  const res = await fetch(`${env.LLM_URL.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: runtime.activeChatModelId,
      messages: [
        { role: "system", content: system },
        { role: "user", content: sample.slice(0, SAMPLE_CHARS) },
      ],
      temperature: 0.2,
      max_tokens: 512,
    }),
  });
  if (!res.ok) return null;

  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) return null;

  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start < 0 || end <= start) return null;

  try {
    const parsed = JSON.parse(content.slice(start, end + 1)) as Record<
      string,
      unknown
    >;
    return IngestSuggestResponseSchema.parse({
      ...parsed,
      source: "model",
    });
  } catch {
    return null;
  }
}

export async function suggestParseProfile(
  env: Env,
  sourceId: string,
): Promise<IngestSuggestResponse> {
  const source = getSourceById(sourceId);
  if (!source) throw new Error("Source not found");
  if (source.extractStatus !== "ready") {
    throw new Error("Source extract is not ready");
  }
  const key = getSourceExtractStorageKey(sourceId);
  if (!key) throw new Error("No extract artifact");
  const text = readExtractArtifact(env.DATA_DIR, key);
  if (!text) throw new Error("Extract missing on disk");

  const sample = text.slice(0, SAMPLE_CHARS);
  const fromModel = await suggestWithModel(env, sample);
  if (fromModel) return fromModel;

  const heuristic = suggestHeuristic(sample);
  return {
    ...heuristic,
    warnings: [
      ...heuristic.warnings,
      "Chat model unavailable — used built-in heuristics instead.",
    ],
  };
}