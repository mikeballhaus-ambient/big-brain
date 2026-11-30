import { z } from "zod";
import { ExtractStatusSchema, SourceIngestStateSchema } from "./schemas.js";

/** SQLite acquire join pipeline — not the same as ingest `extractStatus`. */
export const SqliteStageSchema = z.enum(["pending", "extracted", "processed"]);
export type SqliteStage = z.infer<typeof SqliteStageSchema>;

export const SqliteTableSelectionPatchSchema = z.object({
  selectedTables: z.array(z.string().min(1)),
});
export type SqliteTableSelectionPatch = z.infer<typeof SqliteTableSelectionPatchSchema>;

export const SqliteProcessBatchRequestSchema = z.object({
  sourceIds: z.array(z.string().uuid()).min(1),
});
export type SqliteProcessBatchRequest = z.infer<typeof SqliteProcessBatchRequestSchema>;

export const SqliteProcessBatchResponseSchema = z.object({
  datasetId: z.string().uuid(),
  processedSourceIds: z.array(z.string().uuid()),
  message: z.string(),
});
export type SqliteProcessBatchResponse = z.infer<typeof SqliteProcessBatchResponseSchema>;

export const SqliteColumnSchema = z.object({
  name: z.string(),
  type: z.string(),
  notNull: z.boolean(),
  pk: z.boolean(),
});
export type SqliteColumn = z.infer<typeof SqliteColumnSchema>;

export const SqliteTableSchema = z.object({
  name: z.string(),
  columns: z.array(SqliteColumnSchema),
});
export type SqliteTable = z.infer<typeof SqliteTableSchema>;

export const SqliteSchemaSnapshotSchema = z.object({
  tables: z.array(SqliteTableSchema),
  capturedAt: z.string().datetime(),
});
export type SqliteSchemaSnapshot = z.infer<typeof SqliteSchemaSnapshotSchema>;

export const SqliteJoinConfidenceSchema = z.enum(["fk", "inferred", "manual"]);
export type SqliteJoinConfidence = z.infer<typeof SqliteJoinConfidenceSchema>;

export const SqliteJoinEdgeSchema = z.object({
  id: z.string().uuid(),
  left: z.object({
    sourceId: z.string().uuid(),
    table: z.string(),
    columns: z.array(z.string()),
  }),
  right: z.object({
    sourceId: z.string().uuid(),
    table: z.string(),
    columns: z.array(z.string()),
  }),
  confidence: SqliteJoinConfidenceSchema,
  enabled: z.boolean(),
});
export type SqliteJoinEdge = z.infer<typeof SqliteJoinEdgeSchema>;

export const SqliteJoinViewSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  edgeIds: z.array(z.string().uuid()),
});
export type SqliteJoinView = z.infer<typeof SqliteJoinViewSchema>;

export const SqliteJoinProfileSchema = z.object({
  version: z.number().int().positive(),
  edges: z.array(SqliteJoinEdgeSchema),
  views: z.array(SqliteJoinViewSchema),
  updatedAt: z.string().datetime(),
});
export type SqliteJoinProfile = z.infer<typeof SqliteJoinProfileSchema>;

export const SqliteSourceSummarySchema = z.object({
  id: z.string().uuid(),
  datasetId: z.string().uuid(),
  kind: z.literal("sqlite"),
  label: z.string(),
  mime: z.string().nullable(),
  bytes: z.number().int().nonnegative().nullable(),
  url: z.null(),
  finalUrl: z.null(),
  originalFilename: z.string(),
  schemaSnapshot: SqliteSchemaSnapshotSchema,
  tableNames: z.array(z.string()),
  tableCount: z.number().int().nonnegative(),
  sqliteStage: SqliteStageSchema,
  selectedTables: z.array(z.string()),
  extractStatus: ExtractStatusSchema,
  ingestState: SourceIngestStateSchema.default("none"),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type SqliteSourceSummary = z.infer<typeof SqliteSourceSummarySchema>;

export const SqliteSetResponseSchema = z.object({
  sources: z.array(SqliteSourceSummarySchema),
});
export type SqliteSetResponse = z.infer<typeof SqliteSetResponseSchema>;