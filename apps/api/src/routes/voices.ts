import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  DEFAULT_STANDARD_VOICE_ID,
  CreateVoiceRequestSchema,
  PatchVoiceRequestSchema,
  VoiceGenerateDatasetRequestSchema,
  VoiceExamplesPutRequestSchema,
  VoiceImproveDescriptionRequestSchema,
  buildVoiceSystemPrompt,
  stripVoicePersonalityBlock,
} from "@big-brain/shared";
import {
  VoiceCopilotError,
  generateVoiceDatasetRows,
  improveVoiceDescription,
  rowsToJsonl,
} from "../training/voice-dataset-copilot.js";
import type { Env } from "../env.js";
import { getCompanion, patchCompanion } from "../companion-store.js";
import {
  createVoice,
  deleteVoice,
  getVoice,
  listVoices,
  patchVoice,
  setActiveVoice,
  voiceExportsDir,
} from "../training/voice-registry-store.js";
import {
  getVoiceTrainingConfig,
  patchVoiceTrainingConfig,
} from "../training/voice-config-store.js";
import { resolveCompanionBaseSystemPrompt } from "../training/voice-companion-prompt.js";
import { ensureDefaultStandardVoice } from "../training/ensure-standard-voice.js";
import {
  activateVoicePersonality,
  getCompanionBaseSystemPrompt,
} from "../training/resolve-chat-system-prompt.js";
import { clearPersonalityCapabilityCache } from "../capabilities/voice-training-capability.js";
import { userFacingVoiceTrainError } from "../training/voice-train-errors.js";
import {
  cancelVoiceDockerJob,
  runVoiceDockerTrain,
  runVoiceNpmScript,
  type VoiceTrainProgress,
} from "../training/voice-train-runner.js";
import {
  getVoiceExamplesContent,
  replaceVoiceExamplesJsonl,
} from "../training/voice-exports.js";
import type { FastifyReply, FastifyRequest } from "fastify";

class VoiceTrainRunError extends Error {
  constructor(
    message: string,
    readonly statusCode = 500,
    readonly detail?: string,
  ) {
    super(message);
  }
}

function wantsVoiceTrainSse(request: FastifyRequest): boolean {
  return (request.headers.accept ?? "").includes("text/event-stream");
}

type VoiceDockerJobResult =
  | {
      cancelled: true;
      voice: NonNullable<ReturnType<typeof getVoice>>;
      registry: ReturnType<typeof listVoices>;
    }
  | {
      cancelled?: false;
      voice: NonNullable<ReturnType<typeof patchVoice>>;
      registry: ReturnType<typeof listVoices>;
    };

async function runVoiceDockerJob(
  env: Env,
  id: string,
  voice: NonNullable<ReturnType<typeof getVoice>>,
  service: "train" | "train-merge",
  onProgress?: (update: VoiceTrainProgress) => void,
): Promise<VoiceDockerJobResult> {
  const status = service === "train" ? "training" : "installing";
  const doneStatus = service === "train" ? "trained" : "ready";

  patchVoice(env, id, { status, errorMessage: undefined });
  onProgress?.({
    phase: "queued",
    message:
      service === "train"
        ? "Queued — building LoRA adapter from your bundle…"
        : "Queued — merging adapter for chat…",
  });

  const result = await runVoiceDockerTrain(
    env,
    id,
    voice.adapterRelPath,
    voice.bundleRelPath,
    service,
    onProgress,
  );

  if (result.cancelled) {
    patchVoice(env, id, {
      status: service === "train" ? "ready_to_train" : "trained",
      errorMessage: undefined,
    });
    const registry = listVoices(env);
    const updated = registry.voices.find((v) => v.id === id) ?? voice;
    return { cancelled: true, voice: updated, registry };
  }

  if (!result.ok) {
    const detail = `${result.stderr}\n${result.stdout}`.trim().slice(-2000);
    const userMsg = userFacingVoiceTrainError(detail, service);
    patchVoice(env, id, { status: "failed", errorMessage: userMsg });
    throw new VoiceTrainRunError(
      service === "train" ? "Training failed" : "Install failed",
      500,
      userMsg,
    );
  }

  const updated = patchVoice(env, id, { status: doneStatus, errorMessage: undefined });
  clearPersonalityCapabilityCache();
  return { voice: updated!, registry: listVoices(env) };
}

async function replyVoiceJob(
  request: FastifyRequest,
  reply: FastifyReply,
  run: (onProgress?: (update: VoiceTrainProgress) => void) => ReturnType<typeof runVoiceDockerJob>,
): Promise<void> {
  const wantsStream = wantsVoiceTrainSse(request);

  try {
    if (!wantsStream) {
      const payload = await run();
      reply.send(payload);
      return;
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    });

    const sse = (data: Record<string, unknown>) => {
      reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    sse({
      phase: "start",
      message: "Connected — streaming training logs from the server…",
    });

    const payload = await run((update) => sse(update));
    if ("cancelled" in payload && payload.cancelled) {
      sse({ phase: "cancelled", voice: payload.voice, registry: payload.registry });
    } else {
      sse({ phase: "done", voice: payload.voice, registry: payload.registry });
    }
    reply.raw.end();
  } catch (e) {
    const err =
      e instanceof VoiceTrainRunError
        ? e
        : new VoiceTrainRunError(
            e instanceof Error ? e.message : "Voice job failed",
            500,
          );
    if (wantsStream && reply.raw.headersSent) {
      reply.raw.write(
        `data: ${JSON.stringify({ phase: "error", error: err.message, detail: err.detail })}\n\n`,
      );
      reply.raw.end();
      return;
    }
    reply.status(err.statusCode).send({ error: err.message, detail: err.detail });
  }
}

export async function registerVoiceRoutes(app: FastifyInstance, env: Env) {
  app.get("/api/v1/voices", async () => listVoices(env));

  app.post("/api/v1/voices", async (request, reply) => {
    const parsed = CreateVoiceRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Name is required" });
    }
    const voice = createVoice(env, parsed.data.name);
    return { voice, registry: listVoices(env) };
  });

  app.get("/api/v1/voices/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });
    return { voice, registry: listVoices(env) };
  });

  app.patch("/api/v1/voices/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });
    const parsed = PatchVoiceRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: "Invalid request" });
    if (parsed.data.name === undefined && parsed.data.description === undefined) {
      return reply.status(400).send({ error: "Nothing to update" });
    }
    const updated = patchVoice(env, id, parsed.data);
    return { voice: updated, registry: listVoices(env) };
  });

  app.post("/api/v1/voices/:id/improve-description", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });
    const parsed = VoiceImproveDescriptionRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: "Description is required" });
    try {
      const description = await improveVoiceDescription(env, parsed.data.description);
      const updated = patchVoice(env, id, { description });
      return { description, voice: updated, registry: listVoices(env) };
    } catch (e) {
      const msg =
        e instanceof VoiceCopilotError
          ? e.message
          : "Could not improve description";
      const status = e instanceof VoiceCopilotError ? e.statusCode : 500;
      return reply.status(status).send({ error: msg });
    }
  });

  app.post("/api/v1/voices/:id/generate-dataset", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });
    const parsed = VoiceGenerateDatasetRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: "Description is required" });

    const wantsStream = (request.headers.accept ?? "").includes("text/event-stream");

    const saveRows = (rows: Awaited<ReturnType<typeof generateVoiceDatasetRows>>) => {
      const jsonl = rowsToJsonl(rows);
      const dir = voiceExportsDir(env, id);
      mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      writeFileSync(path.join(dir, `generated-${stamp}.jsonl`), jsonl, "utf8");
      const updated = patchVoice(env, id, {
        description: parsed.data.description.trim(),
        status: "draft",
        errorMessage: undefined,
      });
      return {
        linesWritten: rows.length,
        voice: updated,
        registry: listVoices(env),
      };
    };

    const run = async (
      onProgress?: (update: { phase: string; message: string }) => void,
    ) => {
      const rows = await generateVoiceDatasetRows(env, parsed.data.description, onProgress);
      onProgress?.({ phase: "saving", message: "Saving examples to this voice…" });
      return saveRows(rows);
    };

    try {
      if (!wantsStream) {
        return await run();
      }

      reply.hijack();
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      });

      const sse = (data: Record<string, unknown>) => {
        reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
      };

      sse({
        phase: "start",
        message: "Connected — your description is on its way to the model…",
      });

      const payload = await run((update) => sse(update));
      sse({ phase: "done", ...payload });
      reply.raw.end();
    } catch (e) {
      const msg =
        e instanceof VoiceCopilotError
          ? e.message
          : "Could not create voice dataset";
      const status = e instanceof VoiceCopilotError ? e.statusCode : 500;

      if (wantsStream && reply.raw.headersSent) {
        reply.raw.write(
          `data: ${JSON.stringify({ phase: "error", error: msg })}\n\n`,
        );
        reply.raw.end();
        return;
      }

      return reply.status(status).send({ error: msg });
    }
  });

  app.get("/api/v1/voices/:id/examples", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!getVoice(env, id)) return reply.status(404).send({ error: "Voice not found" });
    return getVoiceExamplesContent(env, id);
  });

  app.put("/api/v1/voices/:id/examples", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!getVoice(env, id)) return reply.status(404).send({ error: "Voice not found" });
    const parsed = VoiceExamplesPutRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: "Invalid examples" });
    try {
      const lineCount = replaceVoiceExamplesJsonl(env, id, parsed.data.jsonl);
      patchVoice(env, id, { status: "draft", errorMessage: undefined });
      return {
        ...getVoiceExamplesContent(env, id),
        lineCount,
        voice: getVoice(env, id),
        registry: listVoices(env),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid JSONL";
      return reply.status(400).send({ error: `Each line must be valid JSON: ${msg}` });
    }
  });

  app.post("/api/v1/voices/:id/examples", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });
    const parsed = z.object({ jsonl: z.string().min(1).max(10_000_000) }).safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: "Invalid examples" });

    const dir = voiceExportsDir(env, id);
    mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    writeFileSync(
      path.join(dir, `chats-${stamp}.jsonl`),
      parsed.data.jsonl.endsWith("\n") ? parsed.data.jsonl : `${parsed.data.jsonl}\n`,
      "utf8",
    );
    patchVoice(env, id, { status: "draft" });
    return { voice: getVoice(env, id), registry: listVoices(env) };
  });

  app.post("/api/v1/voices/:id/prepare", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });

    const result = await runVoiceNpmScript("train:build-sft", env, { VOICE_ID: id });
    if (!result.ok) {
      patchVoice(env, id, { status: "failed", errorMessage: "Could not prepare training data" });
      return reply.status(500).send({
        error: "Could not prepare training data",
        detail: result.stderr.slice(-1500),
      });
    }
    const systemPromptSnapshot = buildVoiceSystemPrompt(
      getCompanionBaseSystemPrompt(env),
      voice.description,
    );
    const updated = patchVoice(env, id, {
      status: "ready_to_train",
      errorMessage: undefined,
      systemPromptSnapshot,
    });
    return { voice: updated, registry: listVoices(env) };
  });

  app.post("/api/v1/voices/:id/train", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });

    await replyVoiceJob(request, reply, (onProgress) =>
      runVoiceDockerJob(env, id, voice, "train", onProgress),
    );
  });

  app.post("/api/v1/voices/:id/install", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });

    await replyVoiceJob(request, reply, (onProgress) =>
      runVoiceDockerJob(env, id, voice, "train-merge", onProgress),
    );
  });

  app.post("/api/v1/voices/:id/cancel-job", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });

    const body = z
      .object({ job: z.enum(["train", "install"]) })
      .safeParse(request.body ?? {});
    if (!body.success) {
      return reply.status(400).send({ error: "Body must include job: train | install" });
    }

    const service = body.data.job === "install" ? "train-merge" : "train";
    const { stopped } = cancelVoiceDockerJob(id, service);
    const expectedStatus = service === "train" ? "training" : "installing";
    if (voice.status === expectedStatus) {
      patchVoice(env, id, {
        status: service === "train" ? "ready_to_train" : "trained",
        errorMessage: undefined,
      });
    }
    return { registry: listVoices(env), stopped };
  });

  app.post("/api/v1/voices/:id/activate", async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      return activateVoicePersonality(env, id);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not activate voice";
      if (message === "Voice not found") {
        return reply.status(404).send({ error: message });
      }
      return reply.status(400).send({ error: message });
    }
  });

  app.post("/api/v1/voices/:id/use", async (request, reply) => {
    const { id } = request.params as { id: string };
    const voice = getVoice(env, id);
    if (!voice) return reply.status(404).send({ error: "Voice not found" });
    if (voice.status !== "ready") {
      return reply.status(400).send({
        error: "This voice is not ready yet. Finish training and install first.",
      });
    }

    try {
      const result = activateVoicePersonality(env, id, { adapterMode: true });
      return result;
    } catch (err) {
      return reply.status(400).send({
        error: err instanceof Error ? err.message : "Could not use voice",
      });
    }
  });

  app.post("/api/v1/voices/use-default", async () => {
    ensureDefaultStandardVoice(env);
    return activateVoicePersonality(env, DEFAULT_STANDARD_VOICE_ID);
  });

  app.delete("/api/v1/voices/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (id === DEFAULT_STANDARD_VOICE_ID) {
      return reply.status(400).send({
        error: "The Standard voice cannot be deleted.",
      });
    }
    if (!getVoice(env, id)) return reply.status(404).send({ error: "Voice not found" });

    const before = listVoices(env);
    const training = getVoiceTrainingConfig(env);
    const wasActive = before.activeVoiceId === id || training.activeVoiceId === id;

    const deleted = deleteVoice(env, id);
    if (!deleted) return reply.status(404).send({ error: "Voice not found" });

    if (wasActive) {
      ensureDefaultStandardVoice(env);
      activateVoicePersonality(env, DEFAULT_STANDARD_VOICE_ID);
    } else if (
      training.activeVoiceId === id ||
      training.adapterRelPath.includes(id) ||
      training.mergedRelPath.includes(id)
    ) {
      patchVoiceTrainingConfig(env, {
        activeVoiceId: training.activeVoiceId === id ? null : training.activeVoiceId,
        adapterRelPath: training.adapterRelPath.includes(id)
          ? "models/lora-companion-voice"
          : training.adapterRelPath,
        mergedRelPath: training.mergedRelPath.includes(id)
          ? "models/companion-voice-merged"
          : training.mergedRelPath,
      });
    }

    return {
      registry: listVoices(env),
      ...(deleted.warnings.length > 0 ? { warnings: deleted.warnings } : {}),
    };
  });
}