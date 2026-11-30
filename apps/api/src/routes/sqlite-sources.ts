import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import {
  SqliteProcessBatchRequestSchema,
  SqliteSchemaSnapshotSchema,
  SqliteSetResponseSchema,
  SqliteSourceSummarySchema,
  SqliteTableSelectionPatchSchema,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { introspectSqliteFile } from "../acquire/sqlite-introspect.js";
import { buildSqliteIngestText } from "../acquire/sqlite-ingest-text.js";
import {
  runSqliteProcessBatch,
  runSqliteSourceExtractStage,
} from "../acquire/sqlite-join-batch.js";
import { getDatasetById } from "../db/datasets.js";
import { getLatestIngestStateForSource } from "../db/ingest-jobs.js";
import {
  getSourceById,
  insertSqliteSource,
  listSqliteSourcesByDataset,
  updateSqliteSelectedTables,
} from "../db/sources.js";
import type { Source } from "@big-brain/shared";
import {
  sqliteDatabaseAbsolutePath,
  writeSqliteDatabase,
} from "../lib/blobs.js";

const SQLITE_EXT = new Set([".sqlite", ".db"]);

function sqliteFilenameExt(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".db")) return ".db";
  if (lower.endsWith(".sqlite")) return ".sqlite";
  return ".sqlite";
}

function toSummary(source: Source) {
  const snapshot = SqliteSchemaSnapshotSchema.parse(source.schemaSnapshot);
  const tableNames = snapshot.tables.map((t) => t.name);
  return SqliteSourceSummarySchema.parse({
    ...source,
    url: null,
    finalUrl: null,
    originalFilename: source.originalFilename ?? source.label,
    schemaSnapshot: snapshot,
    tableNames,
    tableCount: tableNames.length,
    sqliteStage: source.sqliteStage ?? "pending",
    selectedTables: source.sqliteSelectedTables ?? [],
    extractStatus: source.extractStatus,
    ingestState: getLatestIngestStateForSource(source.id),
  });
}

export async function registerSqliteSourceRoutes(
  app: FastifyInstance,
  env: Env,
): Promise<void> {
  app.post<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sources/sqlite",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const part = await request.file({
        limits: { fileSize: env.UPLOAD_MAX_BYTES },
      });
      if (!part) {
        return reply.status(400).send({ error: "Expected multipart file field" });
      }
      const filename = part.filename ?? "upload.sqlite";
      const ext = sqliteFilenameExt(filename);
      if (!SQLITE_EXT.has(ext)) {
        return reply.status(400).send({
          error: "Unsupported file type (use .sqlite or .db)",
        });
      }
      const buffer = await part.toBuffer();
      const sourceId = randomUUID();
      const storageKey = writeSqliteDatabase(env.DATA_DIR, sourceId, buffer, ext);
      const abs = sqliteDatabaseAbsolutePath(env.DATA_DIR, storageKey);
      let schemaSnapshot;
      try {
        schemaSnapshot = introspectSqliteFile(abs);
      } catch (err) {
        return reply.status(400).send({
          error:
            err instanceof Error ? err.message : "Could not read SQLite file",
        });
      }
      const source = insertSqliteSource({
        id: sourceId,
        datasetId: dataset.id,
        label: filename,
        originalFilename: filename,
        mime: "application/x-sqlite3",
        bytes: buffer.byteLength,
        storageKey,
        schemaSnapshot,
      });
      return reply.status(201).send(toSummary(source));
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sqlite/set",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const sources = listSqliteSourcesByDataset(dataset.id)
        .filter((s) => s.schemaSnapshot)
        .map((s) => toSummary(s));
      return SqliteSetResponseSchema.parse({ sources });
    },
  );

  const listTables = async (
    request: { params: { sourceId: string } },
    reply: { status: (n: number) => { send: (b: unknown) => unknown } },
  ) => {
    const source = getSourceById(request.params.sourceId);
    if (!source) {
      return reply.status(404).send({ error: "Source not found" });
    }
    try {
      runSqliteSourceExtractStage(env, source.id);
      const updated = getSourceById(source.id)!;
      return toSummary(updated);
    } catch (err) {
      return reply.status(400).send({
        error: err instanceof Error ? err.message : "List tables failed",
      });
    }
  };

  app.post<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId/sqlite/list-tables",
    listTables,
  );
  app.post<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId/sqlite/extract",
    listTables,
  );

  app.post<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId/sqlite/build-ingest-text",
    async (request, reply) => {
      const source = getSourceById(request.params.sourceId);
      if (!source) {
        return reply.status(404).send({ error: "Source not found" });
      }
      try {
        buildSqliteIngestText(env, source.id);
        const updated = getSourceById(source.id)!;
        return toSummary(updated);
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Build ingest text failed",
        });
      }
    },
  );

  app.patch<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId/sqlite/tables",
    async (request, reply) => {
      const source = getSourceById(request.params.sourceId);
      if (!source) {
        return reply.status(404).send({ error: "Source not found" });
      }
      if (source.kind !== "sqlite") {
        return reply.status(400).send({ error: "Not a SQLite source" });
      }
      if (source.sqliteStage !== "extracted") {
        return reply.status(400).send({
          error: "Run Extract on this database before selecting tables",
        });
      }
      const parsed = SqliteTableSelectionPatchSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid table selection",
          details: parsed.error.flatten(),
        });
      }
      const snapshot = SqliteSchemaSnapshotSchema.safeParse(source.schemaSnapshot);
      if (!snapshot.success) {
        return reply.status(400).send({ error: "Schema snapshot missing" });
      }
      const allowed = new Set(snapshot.data.tables.map((t) => t.name));
      for (const name of parsed.data.selectedTables) {
        if (!allowed.has(name)) {
          return reply.status(400).send({ error: `Unknown table: ${name}` });
        }
      }
      const updated = updateSqliteSelectedTables(source.id, parsed.data.selectedTables);
      return toSummary(updated!);
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sqlite/process",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const parsed = SqliteProcessBatchRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid process request",
          details: parsed.error.flatten(),
        });
      }
      try {
        const result = runSqliteProcessBatch(env, dataset.id, parsed.data.sourceIds);
        return {
          datasetId: dataset.id,
          processedSourceIds: result.processedSourceIds,
          message: "Selected tables marked ready for ingest text build.",
        };
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Process failed",
        });
      }
    },
  );
}