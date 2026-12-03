#!/usr/bin/env node
import { spawn } from "node:child_process";
import { dockerDevHost } from "./docker-dev-host.mjs";
import { loadComposeDotenv } from "./lib/load-compose-dotenv.mjs";

const host = dockerDevHost();

function run(cmd, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: "inherit",
      env,
      shell: false,
    });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

await run("npm", ["run", "build", "-w", "@big-brain/shared"]);

const composeEnv = loadComposeDotenv();

const env = {
  ...process.env,
  CHROMA_URL: `http://${host}:8000`,
  LLM_URL: `http://${host}:8081/v1`,
  EMBED_URL: `http://${host}:8082/v1`,
  DATA_DIR: "./data",
  PORT: "4101",
  ORCHESTRATION_ENABLED: "true",
  INFERENCE_ENGINE: "vllm",
  ALLOW_HTTP_URL_FETCH: process.env.ALLOW_HTTP_URL_FETCH ?? "true",
  URL_FETCH_ALLOWLIST_HOSTS:
    process.env.URL_FETCH_ALLOWLIST_HOSTS ?? "127.0.0.1,localhost",
  BB_VLLM_MAX_MODEL_LEN:
    process.env.BB_VLLM_MAX_MODEL_LEN ??
    composeEnv.BB_VLLM_MAX_MODEL_LEN ??
    "4096",
  RAG_EMBED_LOCAL:
    process.env.RAG_EMBED_LOCAL ?? composeEnv.RAG_EMBED_LOCAL ?? "0",
  BB_ECAN_REFERENCE:
    process.env.BB_ECAN_REFERENCE ?? composeEnv.BB_ECAN_REFERENCE ?? "1",
  BB_ECAN_LAB: process.env.BB_ECAN_LAB ?? composeEnv.BB_ECAN_LAB ?? "1",
  BB_COMPACT_COMPILER:
    process.env.BB_COMPACT_COMPILER ?? composeEnv.BB_COMPACT_COMPILER ?? "0",
  BB_ECAN_ASSURANCE_PROFILE:
    process.env.BB_ECAN_ASSURANCE_PROFILE ??
    composeEnv.BB_ECAN_ASSURANCE_PROFILE ??
    "standard",
  BB_NCP_BENCHMARK_MODE:
    process.env.BB_NCP_BENCHMARK_MODE ??
    composeEnv.BB_NCP_BENCHMARK_MODE ??
    "0",
  BB_MCP_DEBUG: process.env.BB_MCP_DEBUG ?? "1",
  BB_ECAN_CHAT_PROMPT_DEBUG:
    process.env.BB_ECAN_CHAT_PROMPT_DEBUG ??
    composeEnv.BB_ECAN_CHAT_PROMPT_DEBUG ??
    "0",
  BB_ECAN_TOOL_RESULT_OFFLOAD:
    process.env.BB_ECAN_TOOL_RESULT_OFFLOAD ??
    composeEnv.BB_ECAN_TOOL_RESULT_OFFLOAD ??
    "hybrid",
};

await run("npm", ["run", "dev", "-w", "@big-brain/api"], env);