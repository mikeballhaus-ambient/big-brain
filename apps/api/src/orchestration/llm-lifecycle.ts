import type { Env } from "../env.js";
import { createOperation, updateOperation } from "../operations/registry.js";
import { broadcast } from "../ws/hub.js";
import { composeStartLlm, composeStopLlm, getLlmContainerState } from "./llm-compose.js";
import { invalidateLlmModelCache } from "../llm/chat-model-id.js";
import { warmupLlmChat } from "../llm/warmup.js";
import { probeLlm } from "../probes.js";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Serialize start / stop / restart so compose stop+rm cannot race with a parallel start. */
let llmOrchestrationChain: Promise<unknown> = Promise.resolve();

function enqueueLlmOrchestration<T>(work: () => Promise<T>): Promise<T> {
  const next = llmOrchestrationChain.then(work, work);
  llmOrchestrationChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

async function runLlmStartAndWarmup(env: Env, operationId: string): Promise<void> {
  broadcast("runtime", "runtime.llm.starting", {}, operationId);
  invalidateLlmModelCache();
  await composeStartLlm(env);
  broadcast("runtime", "runtime.llm.loading_weights", {}, operationId);

  let ready = false;
  for (let i = 0; i < 120; i++) {
    const container = await getLlmContainerState(env);
        if (container === "exited") {
          throw new Error(
            "LLM container exited during startup (often GPU memory with full merged weights). " +
              "Save Agent again to use AWQ+LoRA, or switch to Default model voice. See docker logs big-brain-llm-1.",
          );
        }
    const probe = await probeLlm(env.LLM_URL);
    if (probe.ok) {
      ready = true;
      break;
    }
    await sleep(1000);
  }

  if (!ready) {
    throw new Error("LLM did not become healthy within 120s");
  }

  broadcast("runtime", "runtime.llm.warming", {}, operationId);
  let warmupLatencyMs: number | undefined;
  let warmupMessage: string | undefined;
  try {
    const warmup = await warmupLlmChat(env);
    warmupLatencyMs = warmup.latencyMs;
  } catch (err) {
    warmupMessage =
      err instanceof Error ? err.message : "warmup completion failed";
  }

  const finalProbe = await probeLlm(env.LLM_URL);
  const models =
    "models" in finalProbe && finalProbe.models ? finalProbe.models : [];
  updateOperation(operationId, { status: "done" });
  broadcast(
    "runtime",
    "runtime.llm.ready",
    { models, warmupLatencyMs, warmupMessage },
    operationId,
  );
}

export function startLlmAsync(env: Env): { operationId: string } {
  const op = createOperation("runtime.llm.start");
  const operationId = op.id;

  void enqueueLlmOrchestration(async () => {
    updateOperation(operationId, { status: "running" });
    try {
      await runLlmStartAndWarmup(env, operationId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "start failed";
      updateOperation(operationId, { status: "failed", message });
      broadcast("runtime", "runtime.llm.error", { message, recoverable: true }, operationId);
    }
  });

  return { operationId };
}

export function stopLlmAsync(env: Env): { operationId: string } {
  const op = createOperation("runtime.llm.stop");
  const operationId = op.id;

  void enqueueLlmOrchestration(async () => {
    updateOperation(operationId, { status: "running" });
    broadcast("runtime", "runtime.llm.stopping", {}, operationId);
    try {
      await composeStopLlm(env);
      invalidateLlmModelCache();
      updateOperation(operationId, { status: "done" });
      broadcast("runtime", "runtime.llm.stopped", { vramFreed: true }, operationId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "stop failed";
      updateOperation(operationId, { status: "failed", message });
      broadcast("runtime", "runtime.llm.error", { message, recoverable: true }, operationId);
    }
  });

  return { operationId };
}

/** Stop (including rm + VRAM pause) then start — use for personality / compose overlay changes. */
export function restartLlmAsync(env: Env): { operationId: string } {
  const op = createOperation("runtime.llm.restart");
  const operationId = op.id;

  void enqueueLlmOrchestration(async () => {
    updateOperation(operationId, { status: "running" });
    broadcast("runtime", "runtime.llm.stopping", {}, operationId);
    try {
      await composeStopLlm(env);
      invalidateLlmModelCache();
      broadcast("runtime", "runtime.llm.stopped", { vramFreed: true }, operationId);
      await runLlmStartAndWarmup(env, operationId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "restart failed";
      updateOperation(operationId, { status: "failed", message });
      broadcast("runtime", "runtime.llm.error", { message, recoverable: true }, operationId);
    }
  });

  return { operationId };
}