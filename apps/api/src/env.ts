import path from "node:path";
import { z } from "zod";
import { repoRoot } from "./lib/repo-root.js";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4100),
  CHROMA_URL: z.string().url().default("http://chroma:8000"),
  LLM_URL: z.string().url().default("http://llm-chat:8081/v1"),
  /** RAG ingest + query embeddings (`llm-embed` compose service). */
  EMBED_URL: z.string().url().default("http://llm-embed:8082/v1"),
  RAG_EMBED_LOCAL: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional()
    .default("0")
    .transform((v) => v === "true" || v === "1"),
  DATA_DIR: z.string().default("/data"),
  INFERENCE_ENGINE: z.enum(["vllm"]).default("vllm"),
  ORCHESTRATION_ENABLED: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .default("true")
    .transform((v) => v === true || v === "true"),
  ALLOW_HTTP_URL_FETCH: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .default("false")
    .transform((v) => v === true || v === "true"),
  /** Dev-only: hostnames that skip private-IP SSRF checks (e.g. fixture static server). */
  URL_FETCH_ALLOWLIST_HOSTS: z
    .string()
    .default("")
    .transform((s) =>
      s
        .split(",")
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean),
    ),
  URL_FETCH_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  /** Cap for total text pulled in one git snapshot (tree + raw files). */
  GIT_SNAPSHOT_MAX_BYTES: z.coerce.number().int().positive().default(32 * 1024 * 1024),
  URL_FETCH_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  URL_FETCH_MAX_REDIRECTS: z.coerce.number().int().nonnegative().default(5),
  URL_PREVIEW_SAMPLE_CHARS: z.coerce.number().int().positive().default(2000),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  /** Must match vLLM `--max-model-len` (compose `BB_VLLM_MAX_MODEL_LEN`). */
  BB_VLLM_MAX_MODEL_LEN: z.coerce.number().int().positive().default(4096),
  /** ECAN reference: P4 audit, OWM checkpoints, plane manifest on chat `done`. */
  BB_ECAN_REFERENCE: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional()
    .default("1")
    .transform((v) => v === "true" || v === "1"),
  /** P0 emits CompetenceProgram JSON before execute (extra LLM pass). */
  BB_COMPACT_COMPILER: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional()
    .default("1")
    .transform((v) => v === "true" || v === "1"),
  BB_ECAN_ASSURANCE_PROFILE: z
    .enum(["baseline", "standard", "high-assurance"])
    .optional()
    .default("high-assurance"),
  /** HMAC key for bundled MCP competence catalog (dev default is reference-only). */
  BB_ECAN_CATALOG_KEY: z.string().optional().default("ecan-reference-catalog-dev"),
  /** Allow `ncpBenchArm` on chat requests for NCP parity eval (off in production by default). */
  BB_NCP_BENCHMARK_MODE: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional()
    .default("1")
    .transform((v) => v === "true" || v === "1"),
  /** Allow GET/PATCH /api/v1/ecan/lab and SQLite `ecan_lab_policy` overrides. */
  BB_ECAN_LAB: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional()
    .default("1")
    .transform((v) => v === "true" || v === "1"),
  /** Optional post-turn LLM judge when audit risk ≥ medium|high (dev default: medium). */
  BB_ECAN_LLM_JUDGE_MIN_RISK: z
    .enum(["off", "medium", "high"])
    .optional()
    .default("medium"),
  /** Sync LLM judge on `delegation_request_tab` when min risk is not off (default on). */
  BB_ECAN_LLM_JUDGE_DELEGATION_GATE: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional()
    .default("1")
    .transform((v) => v === "true" || v === "1"),
  /** Post-turn judge deny/human_review pauses further chat/work until operator continues. */
  BB_ECAN_LLM_JUDGE_SESSION_GATE: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional()
    .default("1")
    .transform((v) => v === "true" || v === "1"),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(): Env {
  const parsed = envSchema.parse(process.env);
  const dataDir = path.isAbsolute(parsed.DATA_DIR)
    ? parsed.DATA_DIR
    : path.resolve(repoRoot(), parsed.DATA_DIR);
  return { ...parsed, DATA_DIR: dataDir };
}