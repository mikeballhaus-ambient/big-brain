import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  VoiceTrainingConfigPatchSchema,
} from "@big-brain/shared";
import { COMPANION_GLOBAL_BASE_PROMPT } from "@big-brain/shared";
import type { Env } from "../env.js";
import { repoRoot } from "../lib/repo-root.js";
import { patchCompanion, getCompanion } from "../companion-store.js";
import { patchVoiceTrainingConfig } from "../training/voice-config-store.js";
import { getVoiceTrainingStatus } from "../training/voice-status.js";

function runNpmScript(
  script: string,
  env: Env,
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const child = spawn("npm", ["run", script], {
      cwd: repoRoot(),
      env: { ...process.env, DATA_DIR: env.DATA_DIR },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout?.on("data", (c) => stdout.push(c.toString()));
    child.stderr?.on("data", (c) => stderr.push(c.toString()));
    child.on("close", (code) => {
      resolve({
        ok: code === 0,
        stdout: stdout.join(""),
        stderr: stderr.join(""),
      });
    });
    child.on("error", (err) => {
      resolve({ ok: false, stdout: "", stderr: err.message });
    });
  });
}

export async function registerTrainingRoutes(app: FastifyInstance, env: Env) {
  app.get("/api/v1/training/status", async () => getVoiceTrainingStatus(env));

  app.patch("/api/v1/training/voice-config", async (request, reply) => {
    const parsed = VoiceTrainingConfigPatchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Invalid voice training config",
        details: parsed.error.flatten(),
      });
    }
    const config = patchVoiceTrainingConfig(env, parsed.data);
    return { config, status: getVoiceTrainingStatus(env) };
  });

  app.post("/api/v1/training/build-sft", async (_request, reply) => {
    const result = await runNpmScript("train:build-sft", env);
    if (!result.ok) {
      return reply.status(500).send({
        error: "build-sft failed",
        stderr: result.stderr.slice(-2000),
      });
    }
    return {
      ok: true,
      output: result.stdout.trim(),
      status: getVoiceTrainingStatus(env),
    };
  });

  app.post("/api/v1/training/save-chat-examples", async (request, reply) => {
    const parsed = z.object({ jsonl: z.string().min(1).max(10_000_000) }).safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid export body" });
    }
    const exportsDir = path.join(env.DATA_DIR, "training", "exports");
    mkdirSync(exportsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const file = path.join(exportsDir, `chat-examples-${stamp}.jsonl`);
    writeFileSync(file, parsed.data.jsonl.endsWith("\n") ? parsed.data.jsonl : `${parsed.data.jsonl}\n`, "utf8");
    return {
      ok: true,
      savedAs: path.relative(env.DATA_DIR, file).replace(/\\/g, "/"),
      status: getVoiceTrainingStatus(env),
    };
  });

  app.post("/api/v1/training/run", async (_request, reply) => {
    const result = await runNpmScript("train:run", env);
    if (!result.ok) {
      return reply.status(500).send({
        error: "Training could not finish",
        detail:
          "Make sure Docker is running and this computer has an NVIDIA graphics card available to Big Brain.",
        stderr: result.stderr.slice(-2000),
      });
    }
    return {
      ok: true,
      output: result.stdout.trim(),
      status: getVoiceTrainingStatus(env),
    };
  });

  app.post("/api/v1/training/merge", async (_request, reply) => {
    const result = await runNpmScript("train:merge", env);
    if (!result.ok) {
      return reply.status(500).send({
        error: "merge failed",
        stderr: result.stderr.slice(-2000),
      });
    }
    return {
      ok: true,
      output: result.stdout.trim(),
      status: getVoiceTrainingStatus(env),
    };
  });

  app.post("/api/v1/training/sync-companion-prompt", async () => {
    const current = getCompanion(env);
    const next = patchCompanion(env, {
      systemPrompt: COMPANION_GLOBAL_BASE_PROMPT,
    });
    return {
      updated: current.systemPrompt !== next.systemPrompt,
      companion: next,
      status: getVoiceTrainingStatus(env),
    };
  });
}