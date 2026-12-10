import { z } from "zod";
import { COMPANION_GLOBAL_BASE_PROMPT } from "./voice-defaults.js";
import { NcpBenchArmSchema, PlaneManifestSchema } from "@ecan-framework/core";
import {
  ChatStreamErrorClassSchema,
  ChatStreamRiskCodeSchema,
} from "./chat-stream-error.js";

export const IngestChunkingSchema = z.object({
  strategy: z.enum(["fixed", "semantic", "paragraph"]).default("paragraph"),
  maxChars: z.number().int().positive().max(8000).default(1200),
  overlapChars: z.number().int().nonnegative().max(2000).default(150),
});
export type IngestChunking = z.infer<typeof IngestChunkingSchema>;

const chunkingSchema = IngestChunkingSchema;

export const DatasetStatusSchema = z.enum([
  "empty",
  "indexing",
  "ready",
  "error",
]);
export type DatasetStatus = z.infer<typeof DatasetStatusSchema>;

export const DatasetSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  vectorCollectionName: z.string().min(1),
  parseProfileId: z.string().uuid().nullable(),
  parseProfileVersion: z.number().int().positive(),
  chunkCount: z.number().int().nonnegative(),
  status: DatasetStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Dataset = z.infer<typeof DatasetSchema>;

export const CreateDatasetRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  /** Optional stable id (e.g. sample packs); ignored if id already exists. */
  id: z.string().uuid().optional(),
  parseProfileId: z.string().uuid().optional(),
});
export type CreateDatasetRequest = z.infer<typeof CreateDatasetRequestSchema>;

export const DeleteDatasetRequestSchema = z.object({
  confirmName: z.string().trim().min(1).max(200),
});
export type DeleteDatasetRequest = z.infer<typeof DeleteDatasetRequestSchema>;

export const ExtractStatusSchema = z.enum(["pending", "ready", "failed"]);
export type ExtractStatus = z.infer<typeof ExtractStatusSchema>;

export const SourceIngestStateSchema = z.enum([
  "none",
  "queued",
  "running",
  "done",
  "failed",
]);
export type SourceIngestState = z.infer<typeof SourceIngestStateSchema>;

export const SourceKindSchema = z.enum([
  "file",
  "url",
  "sqlite",
  "api",
  "feed",
  "git",
]);
export type SourceKind = z.infer<typeof SourceKindSchema>;

export const SourceSchema = z.object({
  id: z.string().uuid(),
  datasetId: z.string().uuid(),
  kind: SourceKindSchema,
  label: z.string(),
  mime: z.string().nullable(),
  bytes: z.number().int().nonnegative().nullable(),
  url: z.string().url().nullable(),
  finalUrl: z.string().url().nullable(),
  /** SQLite upload — display name; null for file/url. */
  originalFilename: z.string().nullable().optional(),
  /** Introspected schema; populated after sqlite upload. */
  schemaSnapshot: z.unknown().nullable().optional(),
  /** Join-prep pipeline: pending → extracted → processed (sqlite only). */
  sqliteStage: z.enum(["pending", "extracted", "processed"]).optional(),
  /** Tables selected for the next join/process batch (sqlite only). */
  sqliteSelectedTables: z.array(z.string()).optional(),
  extractStatus: ExtractStatusSchema,
  extractError: z.string().nullable().optional(),
  ingestState: SourceIngestStateSchema.default("none"),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Source = z.infer<typeof SourceSchema>;

export const UrlSourceRequestSchema = z.object({
  url: z.string().url(),
});
export type UrlSourceRequest = z.infer<typeof UrlSourceRequestSchema>;

export const PatchSourceLabelRequestSchema = z.object({
  label: z.string().trim().min(1).max(200),
});
export type PatchSourceLabelRequest = z.infer<typeof PatchSourceLabelRequestSchema>;

export const UrlPreviewResponseSchema = z.object({
  url: z.string().url(),
  finalUrl: z.string().url(),
  charCount: z.number().int().nonnegative(),
  sample: z.string(),
  title: z.string().optional(),
});
export type UrlPreviewResponse = z.infer<typeof UrlPreviewResponseSchema>;

export const IngestChunkPreviewSchema = z.object({
  index: z.number().int().nonnegative(),
  text: z.string(),
  charCount: z.number().int().nonnegative(),
});
export type IngestChunkPreview = z.infer<typeof IngestChunkPreviewSchema>;

export const IngestPreviewRequestSchema = z.object({
  chunking: IngestChunkingSchema.partial().optional(),
});
export type IngestPreviewRequest = z.infer<typeof IngestPreviewRequestSchema>;

export const IngestPreviewResponseSchema = z.object({
  sourceId: z.string().uuid(),
  chunkCount: z.number().int().nonnegative(),
  chunks: z.array(IngestChunkPreviewSchema),
  chunking: IngestChunkingSchema,
});
export type IngestPreviewResponse = z.infer<typeof IngestPreviewResponseSchema>;

export const IngestSuggestResponseSchema = z.object({
  contentType: z.enum(["prose", "table", "mixed", "qa"]),
  chunking: IngestChunkingSchema,
  rationale: z.string(),
  warnings: z.array(z.string()).default([]),
  source: z.enum(["model", "heuristic"]),
});
export type IngestSuggestResponse = z.infer<typeof IngestSuggestResponseSchema>;

export const IngestCommitRequestSchema = z.object({
  chunking: IngestChunkingSchema.partial().optional(),
});
export type IngestCommitRequest = z.infer<typeof IngestCommitRequestSchema>;

export const IngestCommitResponseSchema = z.object({
  jobId: z.string().uuid(),
  sourceId: z.string().uuid(),
  dataset: DatasetSchema,
  chunkCount: z.number().int().nonnegative(),
});
export type IngestCommitResponse = z.infer<typeof IngestCommitResponseSchema>;

export const IngestJobStateSchema = z.enum([
  "queued",
  "running",
  "done",
  "failed",
]);
export type IngestJobState = z.infer<typeof IngestJobStateSchema>;

export const IngestJobSchema = z.object({
  id: z.string().uuid(),
  sourceId: z.string().uuid(),
  datasetId: z.string().uuid(),
  state: IngestJobStateSchema,
  statsChunks: z.number().int().nonnegative().nullable(),
  errorMessage: z.string().nullable(),
  sourceLabel: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type IngestJob = z.infer<typeof IngestJobSchema>;

export const ParseProfileSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  version: z.number().int().positive(),
  contentType: z.enum(["prose", "table", "mixed", "qa"]).default("prose"),
  chunking: chunkingSchema,
});
export type ParseProfile = z.infer<typeof ParseProfileSchema>;

export const AgentProfileSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().optional(),
  systemPrompt: z.string().default(COMPANION_GLOBAL_BASE_PROMPT),
  datasetIds: z.array(z.string().uuid()).default([]),
  ragTopK: z.number().int().positive().default(8),
  temperature: z.number().min(0).max(1).default(0.7),
  /** Non–app questions: prefer these dataset ids when hits exist (see Agent → RAG behavior). */
  ragFocusDatasetIds: z.array(z.string().uuid()).default([]),
  /** Appended to built-in RAG grounding rules each turn (when RAG runs). */
  ragExtraGroundingRules: z.string().max(4_000).default(""),
  /** Default MCP servers selected for new chat tabs (subset of globally enabled configs). */
  defaultMcpServerIds: z.array(z.string().uuid()).default([]),
});
export type AgentProfile = z.infer<typeof AgentProfileSchema>;

export const CompanionPatchRequestSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  systemPrompt: z.string().max(10_000).optional(),
  ragTopK: z.number().int().min(1).max(32).optional(),
  temperature: z.number().min(0).max(1).optional(),
  ragFocusDatasetIds: z.array(z.string().uuid()).optional(),
  ragExtraGroundingRules: z.string().max(4_000).optional(),
  defaultMcpServerIds: z.array(z.string().uuid()).optional(),
  addDatasetIds: z.array(z.string().uuid()).optional(),
  removeDatasetIds: z.array(z.string().uuid()).optional(),
});
export type CompanionPatchRequest = z.infer<typeof CompanionPatchRequestSchema>;

export const AttachedDatasetSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  chunkCount: z.number().int().nonnegative(),
  status: DatasetStatusSchema,
});
export type AttachedDatasetSummary = z.infer<typeof AttachedDatasetSummarySchema>;

export const CompanionSummarySchema = z.object({
  companion: AgentProfileSchema,
  datasets: z.array(AttachedDatasetSummarySchema),
  totalChunks: z.number().int().nonnegative(),
});
export type CompanionSummary = z.infer<typeof CompanionSummarySchema>;

export const RagHitSchema = z.object({
  datasetId: z.string().uuid(),
  datasetName: z.string(),
  sourceId: z.string(),
  sourceLabel: z.string(),
  sourceKind: z.enum(["file", "url", "sqlite", "api", "feed", "git"]),
  chunkIndex: z.number().int().nonnegative(),
  snippet: z.string(),
  distance: z.number(),
});
export type RagHit = z.infer<typeof RagHitSchema>;

/** Chat base weights — not a persona; see docs/gpu-model-tiers.md */
export const ChatModelVariantIdSchema = z.enum(["light", "balanced", "quality"]);
export type ChatModelVariantId = z.infer<typeof ChatModelVariantIdSchema>;

export const ChatModelVariantSchema = z.object({
  id: ChatModelVariantIdSchema,
  label: z.string(),
  tagline: z.string(),
  minVramGb: z.number().positive(),
  recommendedVramGb: z.number().positive(),
  hfModelId: z.string(),
  llmModelId: z.string(),
  enableThinking: z.boolean().optional(),
  quantization: z.string().optional(),
});
export type ChatModelVariant = z.infer<typeof ChatModelVariantSchema>;

export const ModelManifestSchema = z.object({
  schemaVersion: z.number().int(),
  family: z.string(),
  inferenceEngine: z.string(),
  targetInferenceEngine: z.string().optional(),
  defaultChatVariantId: ChatModelVariantIdSchema,
  chatVariants: z.array(ChatModelVariantSchema).min(1),
  embed: z.object({
    hfModelId: z.string(),
    llmModelId: z.string(),
    dimensions: z.number().int().positive().optional(),
  }),
});
export type ModelManifest = z.infer<typeof ModelManifestSchema>;

const manifestVariantCheckSchema = z.object({
  id: ChatModelVariantIdSchema,
  hfModelId: z.string(),
  llmModelId: z.string(),
  active: z.boolean(),
  loadedOnLlm: z.boolean(),
});

export const ManifestVerifySchema = z.object({
  ok: z.boolean(),
  manifestPath: z.string(),
  activeChatModelId: z.string(),
  activeEmbedModelId: z.string(),
  llmReachable: z.boolean(),
  activeChatLoaded: z.boolean(),
  embedNote: z.string(),
  variants: z.array(manifestVariantCheckSchema),
  messages: z.array(z.string()),
});
export type ManifestVerify = z.infer<typeof ManifestVerifySchema>;

export const RuntimeConfigSchema = z.object({
  chatModelVariantId: ChatModelVariantIdSchema.default("light"),
  activeChatModelId: z.string(),
  activeEmbedModelId: z.string(),
  chatGgufPath: z.string().optional(),
  embedGgufPath: z.string().optional(),
  llmNGpuLayers: z.number().int().nonnegative().default(99),
  chatMaxTokens: z.number().int().positive().default(4096),
  embeddingMaxChars: z.number().int().positive().default(8000),
  enableThinking: z.boolean().default(false),
  expertLlmUrlOverride: z.string().url().optional(),
});
export type RuntimeConfig = z.infer<typeof RuntimeConfigSchema>;

const serviceProbeSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
  latencyMs: z.number().optional(),
});

const llmProbeSchema = serviceProbeSchema.extend({
  models: z.array(z.string()).optional(),
});

export const RuntimeStatusSchema = z.object({
  api: serviceProbeSchema,
  chroma: serviceProbeSchema,
  /** Chat vLLM (`llm-chat` compose service). */
  llm: llmProbeSchema,
  /** RAG embeddings (`llm-embed` compose service). */
  embed: llmProbeSchema,
  overall: z.enum(["running", "degraded", "stopped", "starting"]),
});
export type RuntimeStatus = z.infer<typeof RuntimeStatusSchema>;

export const ChatMessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatStreamRequestSchema = z.object({
  messages: z.array(ChatMessageSchema).min(1),
  useRag: z.boolean().optional().default(true),
  /** Subset of attached agent datasets for this turn; omit = all attached. */
  datasetIds: z.array(z.string().uuid()).optional(),
  /** Enabled MCP server configs to use this turn; omit = all globally enabled stdio servers when useTools is true. */
  mcpServerIds: z.array(z.string().uuid()).optional(),
  /** Default: true when mcpServerIds is non-empty. */
  useTools: z.boolean().optional(),
  /** ECAN OWM session; server assigns UUID when omitted and ECAN reference is on. */
  ecanSessionId: z.string().uuid().optional(),
  /** NCP benchmark arm — honored only when `BB_NCP_BENCHMARK_MODE=1` on the API. */
  ncpBenchArm: NcpBenchArmSchema.optional(),
});
export type ChatStreamRequest = z.infer<typeof ChatStreamRequestSchema>;

export const ChatToolActivityItemSchema = z.object({
  toolCallId: z.string(),
  toolName: z.string(),
  serverName: z.string().optional(),
  ok: z.boolean(),
  resultPreview: z.string().optional(),
  durationMs: z.number().optional(),
});
export type ChatToolActivityItem = z.infer<typeof ChatToolActivityItemSchema>;

/** Per-turn RAG footer metadata (retrieval may run with zero hits). */
export const ChatRagFootnoteSchema = z.object({
  attempted: z.boolean(),
  searchedDatasetNames: z.array(z.string()),
  hitCount: z.number().int().nonnegative(),
  retrievalFailed: z.boolean().optional(),
  /** First API/Chroma/embed error (truncated) when retrievalFailed. */
  retrievalErrorHint: z.string().optional(),
});
export type ChatRagFootnote = z.infer<typeof ChatRagFootnoteSchema>;

export const ChatStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("token"), delta: z.string() }),
  z.object({ type: z.literal("rag_hits"), hits: z.array(RagHitSchema) }),
  z.object({
    type: z.literal("tool_call_start"),
    toolCallId: z.string(),
    toolName: z.string(),
    openAiToolName: z.string().optional(),
    serverName: z.string().optional(),
    argumentsPreview: z.string().optional(),
  }),
  z.object({
    type: z.literal("tool_call_done"),
    toolCallId: z.string(),
    toolName: z.string(),
    openAiToolName: z.string().optional(),
    serverName: z.string().optional(),
    ok: z.boolean(),
    resultPreview: z.string().optional(),
    durationMs: z.number().optional(),
  }),
  z.object({
    type: z.literal("tool_error"),
    toolCallId: z.string().optional(),
    toolName: z.string().optional(),
    message: z.string(),
  }),
  z.object({
    type: z.literal("done"),
    messageId: z.string().uuid(),
    assistantMessage: ChatMessageSchema,
    ragHits: z.array(RagHitSchema).optional(),
    ragFootnote: ChatRagFootnoteSchema.optional(),
    toolActivity: z.array(ChatToolActivityItemSchema).optional(),
    planeManifest: PlaneManifestSchema.optional(),
    ecanSessionId: z.string().uuid().optional(),
    /** When lab chatPromptDebug is on — fetch dump / OWM projection. */
    promptDebug: z
      .object({
        turnId: z.string().uuid(),
        virtualPath: z.string().min(1),
      })
      .optional(),
  }),
  z.object({
    type: z.literal("error"),
    message: z.string(),
    errorClass: ChatStreamErrorClassSchema.optional(),
    riskCode: ChatStreamRiskCodeSchema.optional(),
  }),
]);
export type ChatStreamEvent = z.infer<typeof ChatStreamEventSchema>;

export const WsEventSchema = z.object({
  id: z.string().uuid(),
  operationId: z.string().uuid().optional(),
  channel: z.enum(["runtime", "jobs", "train", "ingest", "system"]),
  type: z.string(),
  ts: z.string(),
  payload: z.record(z.unknown()),
});
export type WsEvent = z.infer<typeof WsEventSchema>;

export const OperationStatusSchema = z.object({
  id: z.string().uuid(),
  kind: z.string(),
  status: z.enum(["accepted", "running", "done", "failed"]),
  message: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OperationStatus = z.infer<typeof OperationStatusSchema>;

export const McpTransportSchema = z.enum(["stdio", "http"]);
export type McpTransport = z.infer<typeof McpTransportSchema>;

export const McpServerHeaderSchema = z.object({
  name: z.string().min(1).max(200),
  value: z.string().max(4000),
});
export type McpServerHeader = z.infer<typeof McpServerHeaderSchema>;

export const McpServerConfigSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  enabled: z.boolean(),
  transport: McpTransportSchema,
  command: z.string().max(500).optional(),
  args: z.array(z.string().max(500)).max(32).optional(),
  cwd: z.string().max(1000).optional(),
  env: z.record(z.string(), z.string()).optional(),
  url: z.string().url().optional(),
  headers: z.array(McpServerHeaderSchema).max(20).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type McpServerConfig = z.infer<typeof McpServerConfigSchema>;

export const CreateMcpServerRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    enabled: z.boolean().optional().default(true),
    transport: McpTransportSchema.default("stdio"),
    command: z.string().trim().max(500).optional(),
    args: z.array(z.string().max(500)).max(32).optional(),
    cwd: z.string().trim().max(1000).optional(),
    env: z.record(z.string(), z.string()).optional(),
    url: z.string().url().optional(),
    headers: z.array(McpServerHeaderSchema).max(20).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.transport === "stdio") {
      if (!data.command?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "command is required for stdio transport",
          path: ["command"],
        });
      }
    }
    if (data.transport === "http") {
      if (!data.url) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "url is required for http transport",
          path: ["url"],
        });
      }
    }
  });
export type CreateMcpServerRequest = z.infer<typeof CreateMcpServerRequestSchema>;

export const PatchMcpServerRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    enabled: z.boolean().optional(),
    transport: McpTransportSchema.optional(),
    command: z.string().trim().max(500).optional(),
    args: z.array(z.string().max(500)).max(32).optional(),
    cwd: z.string().trim().max(1000).optional(),
    env: z.record(z.string(), z.string()).optional(),
    url: z.string().url().optional(),
    headers: z.array(McpServerHeaderSchema).max(20).optional(),
  })
  .refine((p) => Object.keys(p).length > 0, { message: "empty patch" });
export type PatchMcpServerRequest = z.infer<typeof PatchMcpServerRequestSchema>;

export const McpToolPreviewSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
});
export type McpToolPreview = z.infer<typeof McpToolPreviewSchema>;

export const McpServerTestResultSchema = z.object({
  ok: z.boolean(),
  connected: z.boolean(),
  toolCount: z.number().int().nonnegative().optional(),
  tools: z.array(McpToolPreviewSchema).optional(),
  error: z.string().optional(),
  durationMs: z.number().int().nonnegative().optional(),
});
export type McpServerTestResult = z.infer<typeof McpServerTestResultSchema>;

export const McpImportRequestSchema = z.object({
  json: z.string().min(2).max(100_000),
});
export type McpImportRequest = z.infer<typeof McpImportRequestSchema>;

export const McpImportSkippedSchema = z.object({
  key: z.string(),
  reason: z.string(),
});
export type McpImportSkipped = z.infer<typeof McpImportSkippedSchema>;

export const McpImportResultSchema = z.object({
  created: z.array(McpServerConfigSchema),
  skipped: z.array(McpImportSkippedSchema),
});
export type McpImportResult = z.infer<typeof McpImportResultSchema>;
export const DEFAULT_COMPANION = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Agent",
  systemPrompt: COMPANION_GLOBAL_BASE_PROMPT,
} as const;