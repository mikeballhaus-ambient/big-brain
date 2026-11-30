import type { FastifyBaseLogger } from "fastify";
import type { Env } from "../env.js";
import { ensureLlmVoiceOverlayOnBoot } from "../orchestration/llm-voice-align.js";

let scheduled = false;

/** Align llm compose with voice-config, then warmup when llm is up (`npm run dev`). */
export function scheduleLlmWarmupOnBoot(env: Env, log: FastifyBaseLogger): void {
  if (scheduled) return;
  scheduled = true;
  void (async () => {
    await new Promise((r) => setTimeout(r, 2000));
    await ensureLlmVoiceOverlayOnBoot(env, log);
  })();
}