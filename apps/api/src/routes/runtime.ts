import { z } from "zod";
import type { FastifyInstance } from "fastify";
import {
  ChatModelVariantIdSchema,
  RuntimeConfigSchema,
  RuntimeStatusSchema,
  type RuntimeStatus,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { probeChroma, probeLlm } from "../probes.js";
import { loadModelManifest } from "../manifest/load-model-manifest.js";
import {
  getRuntimeConfig,
  setChatVariant,
} from "../runtime-config-store.js";
import {
  restartLlmAsync,
  startLlmAsync,
  stopLlmAsync,
} from "../orchestration/llm-lifecycle.js";
import { verifyManifest } from "../manifest/verify-manifest.js";

function overallFrom(
  apiOk: boolean,
  chromaOk: boolean,
  llmOk: boolean,
  embedOk: boolean,
): RuntimeStatus["overall"] {
  if (!apiOk) return "stopped";
  if (chromaOk && llmOk && embedOk) return "running";
  if (chromaOk && llmOk) return "degraded";
  if (chromaOk || llmOk || embedOk) return "degraded";
  return "degraded";
}

export async function registerRuntimeRoutes(app: FastifyInstance, env: Env) {
  app.get("/api/v1/runtime/status", async () => {
    const [chroma, llm, embed] = await Promise.all([
      probeChroma(env.CHROMA_URL),
      probeLlm(env.LLM_URL),
      probeLlm(env.EMBED_URL),
    ]);

    const status: RuntimeStatus = {
      api: { ok: true },
      chroma: {
        ok: chroma.ok,
        latencyMs: chroma.latencyMs,
        message: chroma.message,
      },
      llm: {
        ok: llm.ok,
        latencyMs: llm.latencyMs,
        message: llm.message,
        models: "models" in llm ? llm.models : undefined,
      },
      embed: {
        ok: embed.ok,
        latencyMs: embed.latencyMs,
        message: embed.message,
        models: "models" in embed ? embed.models : undefined,
      },
      overall: overallFrom(true, chroma.ok, llm.ok, embed.ok),
    };

    return RuntimeStatusSchema.parse(status);
  });

  app.get("/api/v1/runtime/config", async () => {
    return RuntimeConfigSchema.parse(getRuntimeConfig(env));
  });

  app.get("/api/v1/runtime/manifest", async () => {
    return loadModelManifest();
  });

  app.get("/api/v1/runtime/manifest/verify", async () => {
    return verifyManifest(env);
  });

  app.get("/api/v1/runtime/chat-variants", async () => {
    const manifest = loadModelManifest();
    const active = getRuntimeConfig(env).chatModelVariantId;
    return {
      family: manifest.family,
      inferenceEngine: manifest.inferenceEngine,
      defaultId: manifest.defaultChatVariantId,
      activeId: active,
      variants: manifest.chatVariants,
    };
  });

  app.patch("/api/v1/runtime/config", async (request, reply) => {
    const bodySchema = z
      .object({
        chatModelVariantId: ChatModelVariantIdSchema.optional(),
      })
      .strict();
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid config patch" });
    }
    if (!parsed.data.chatModelVariantId) {
      return RuntimeConfigSchema.parse(getRuntimeConfig(env));
    }
    try {
      const config = setChatVariant(env, parsed.data.chatModelVariantId);
      return RuntimeConfigSchema.parse(config);
    } catch (e) {
      return reply.status(400).send({
        error: e instanceof Error ? e.message : "Invalid variant",
      });
    }
  });

  app.post("/api/v1/runtime/llm/start", async (_request, reply) => {
    const { operationId } = startLlmAsync(env);
    return reply.status(202).send({ operationId, status: "accepted" });
  });

  app.post("/api/v1/runtime/llm/stop", async (_request, reply) => {
    const { operationId } = stopLlmAsync(env);
    return reply.status(202).send({ operationId, status: "accepted" });
  });

  app.post("/api/v1/runtime/llm/restart", async (_request, reply) => {
    const { operationId } = restartLlmAsync(env);
    return reply.status(202).send({ operationId, status: "accepted" });
  });
}