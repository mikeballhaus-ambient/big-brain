import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import websocket from "@fastify/websocket";
import { loadEnv } from "./env.js";
import { registerChatRoutes } from "./routes/chat.js";
import { registerEcanRoutes } from "./routes/ecan.js";
import { registerRuntimeRoutes } from "./routes/runtime.js";
import { registerWsRoutes } from "./routes/ws.js";
import { registerOperationRoutes } from "./routes/operations.js";
import {
  registerDatasetRoutes,
  registerIngestJobRoutes,
} from "./routes/datasets.js";
import { registerSourceRoutes } from "./routes/sources.js";
import { registerApiSourceRoutes } from "./routes/api-sources.js";
import { registerFeedSourceRoutes } from "./routes/feed-sources.js";
import { registerGitSourceRoutes } from "./routes/git-sources.js";
import { registerSqliteSourceRoutes } from "./routes/sqlite-sources.js";
import { registerCompanionRoutes } from "./routes/companion.js";
import { registerSessionTodoRoutes } from "./routes/session-todos.js";
import { registerSessionDelegationRoutes } from "./routes/session-delegations.js";
import { registerTrainingRoutes } from "./routes/training.js";
import { registerVoiceRoutes } from "./routes/voices.js";
import { registerCapabilityRoutes } from "./routes/capabilities.js";
import { registerMcpServerRoutes } from "./routes/mcp-servers.js";
import { ensureCompanionProfileReady, getCompanion } from "./companion-store.js";
import { ensureVoiceRegistryReady } from "./training/voice-registry-store.js";
import { ensureVoiceTrainingConfigReady } from "./training/voice-config-store.js";
import { ensureDefaultMcpServers } from "./mcp/mcp-store.js";
import { ensureEcanLabPolicyReady } from "./ecan/ecan-lab-store.js";
import { ensureCompetenceCatalogReady } from "./ecan/competence-catalog.js";
import {
  ensureDefaultStandardVoice,
  ensureStandardVoiceActiveWhenIdle,
  reconcileVoiceModeWhenStandardActive,
} from "./training/ensure-standard-voice.js";
import { initDb, getDb } from "./db/init.js";
import { repairIngestJobsFromChroma } from "./db/repair-ingest-jobs.js";
import { scheduleLlmWarmupOnBoot } from "./lib/schedule-llm-warmup-on-boot.js";
import { scheduleMcpWarmupOnBoot } from "./lib/schedule-mcp-warmup-on-boot.js";
import { mcpRuntimePool } from "./mcp/mcp-runtime-pool.js";
import { attachMcpRuntimeLogger } from "./mcp/mcp-debug-log.js";
import { configureEcanSqlite } from "@ecan-framework/node";
import { ensureHostTodoSchema } from "./session-todos/host-todo-store.js";

const env = loadEnv();

initDb(env.DATA_DIR);
configureEcanSqlite(getDb);
ensureHostTodoSchema();
ensureEcanLabPolicyReady(env);
ensureCompetenceCatalogReady(env);
const mcpSeeded = ensureDefaultMcpServers(env);
if (mcpSeeded.length > 0) {
  console.log(`[big-brain] seeded MCP presets: ${mcpSeeded.join(", ")}`);
}
ensureVoiceRegistryReady(env);
ensureVoiceTrainingConfigReady(env);
ensureCompanionProfileReady(env);
ensureDefaultStandardVoice(env);
getCompanion(env);
if (ensureStandardVoiceActiveWhenIdle(env)) {
  console.log("[big-brain] activated Standard voice (default personality)");
}
if (reconcileVoiceModeWhenStandardActive(env)) {
  console.log("[big-brain] reset voice training mode to off (Standard personality)");
}
try {
  await repairIngestJobsFromChroma(env);
} catch (err) {
  console.warn(
    "[big-brain] ingest_jobs repair skipped:",
    err instanceof Error ? err.message : err,
  );
}

const app = Fastify({ logger: true });
attachMcpRuntimeLogger(app.log);

await app.register(cors, { origin: true });
await app.register(multipart);
await app.register(websocket);
await registerRuntimeRoutes(app, env);
await registerOperationRoutes(app);
await registerWsRoutes(app);
await registerChatRoutes(app, env);
await registerSessionTodoRoutes(app, env);
await registerSessionDelegationRoutes(app, env);
await registerEcanRoutes(app, env);
await registerDatasetRoutes(app, env);
await registerIngestJobRoutes(app);
await registerSourceRoutes(app, env);
await registerSqliteSourceRoutes(app, env);
await registerApiSourceRoutes(app, env);
await registerFeedSourceRoutes(app, env);
await registerGitSourceRoutes(app, env);
await registerCompanionRoutes(app, env);
await registerTrainingRoutes(app, env);
await registerVoiceRoutes(app, env);
await registerCapabilityRoutes(app, env);
await registerMcpServerRoutes(app, env);

app.get("/api/v1/health", async () => ({ ok: true }));

const host = "0.0.0.0";
await app.listen({ port: env.PORT, host });
scheduleLlmWarmupOnBoot(env, app.log);
scheduleMcpWarmupOnBoot(env, app.log);

async function shutdownMcpPool(signal: string) {
  app.log.info(`[big-brain] ${signal} — closing MCP runtime pool`);
  await mcpRuntimePool.shutdown();
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void shutdownMcpPool(signal).finally(() => process.exit(0));
  });
}