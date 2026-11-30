import type { FastifyInstance } from "fastify";
import {
  IngestCommitRequestSchema,
  IngestPreviewRequestSchema,
  PatchSourceLabelRequestSchema,
  UrlSourceRequestSchema,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { getDatasetById } from "../db/datasets.js";
import { getLatestIngestStateForSource } from "../db/ingest-jobs.js";
import {
  deleteSourceById,
  getSourceById,
  insertSource,
  listSourcesByDataset,
  markSourceExtractFailed,
  markSourceExtractReady,
  updateSourceLabel,
} from "../db/sources.js";
import { fetchUrlAsText } from "../fetch/safe-url-fetch.js";
import {
  ALLOWED_FILE_EXT,
  fileExtensionFromFilename,
  fileMime,
  textFromUpload,
} from "../acquire/file-text-extract.js";
import {
  deleteSourceBlobDir,
  writeExtractArtifact,
  writePdfArtifact,
  writeWordArtifact,
} from "../lib/blobs.js";
import { commitIngest, previewIngest } from "../ingest/run-ingest.js";
import { deleteChunksBySourceId } from "../ingest/chroma-store.js";
import { suggestParseProfile } from "../ingest/suggest-parse.js";
import { syncDatasetChunkCountFromJobs } from "../db/datasets.js";

export async function registerSourceRoutes(app: FastifyInstance, env: Env) {
  const fetchOpts = () => ({
    allowHttp: env.ALLOW_HTTP_URL_FETCH,
    allowlistHosts: env.URL_FETCH_ALLOWLIST_HOSTS,
    maxBytes: env.URL_FETCH_MAX_BYTES,
    timeoutMs: env.URL_FETCH_TIMEOUT_MS,
    maxRedirects: env.URL_FETCH_MAX_REDIRECTS,
  });

  app.get<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sources",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const sources = listSourcesByDataset(dataset.id).map((s) => ({
        ...s,
        ingestState: getLatestIngestStateForSource(s.id),
      }));
      return { sources };
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sources/url/preview",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const parsed = UrlSourceRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid URL",
          details: parsed.error.flatten(),
        });
      }
      try {
        const fetched = await fetchUrlAsText(parsed.data.url, fetchOpts());
        const sample = fetched.text.slice(0, env.URL_PREVIEW_SAMPLE_CHARS);
        return {
          url: parsed.data.url,
          finalUrl: fetched.finalUrl,
          charCount: fetched.text.length,
          sample,
          title: fetched.title,
        };
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "URL fetch failed",
        });
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sources/url",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const parsed = UrlSourceRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid URL",
          details: parsed.error.flatten(),
        });
      }
      try {
        const fetched = await fetchUrlAsText(parsed.data.url, fetchOpts());
        const source = insertSource({
          datasetId: dataset.id,
          kind: "url",
          label: fetched.title ?? new URL(fetched.finalUrl).hostname,
          mime: "text/plain",
          bytes: Buffer.byteLength(fetched.text, "utf8"),
          url: parsed.data.url,
          finalUrl: fetched.finalUrl,
        });
        const storageKey = writeExtractArtifact(env.DATA_DIR, source.id, fetched.text);
        const ready = markSourceExtractReady(source.id, storageKey);
        return reply.status(201).send(ready);
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "URL fetch failed",
        });
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sources/file",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const part = await request.file({ limits: { fileSize: env.UPLOAD_MAX_BYTES } });
      if (!part) {
        return reply.status(400).send({ error: "Expected multipart file field" });
      }
      const filename = part.filename ?? "upload.txt";
      const ext = fileExtensionFromFilename(filename);
      if (!ALLOWED_FILE_EXT.has(ext)) {
        return reply.status(400).send({
          error: "Unsupported file type (.txt, .md, .pdf, .doc, .docx)",
        });
      }
      const buffer = await part.toBuffer();
      const source = insertSource({
        datasetId: dataset.id,
        kind: "file",
        label: filename,
        mime: fileMime(filename, ext),
        bytes: buffer.byteLength,
        url: null,
        finalUrl: null,
        originalFilename: filename,
      });

      if (ext === ".pdf") {
        writePdfArtifact(env.DATA_DIR, source.id, buffer);
      } else if (ext === ".doc" || ext === ".docx") {
        writeWordArtifact(env.DATA_DIR, source.id, buffer, ext);
      }

      try {
        const { text, pageCount, charCount } = await textFromUpload(buffer, ext);
        const storageKey = writeExtractArtifact(env.DATA_DIR, source.id, text);
        const ready = markSourceExtractReady(source.id, storageKey);
        return reply.status(201).send({
          ...ready,
          extractStats:
            pageCount !== undefined ? { pageCount, charCount } : { charCount },
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Extract failed";
        const failed = markSourceExtractFailed(source.id, message);
        return reply.status(422).send({
          error: message,
          source: failed,
        });
      }
    },
  );

  app.get<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId",
    async (request, reply) => {
      const source = getSourceById(request.params.sourceId);
      if (!source) {
        return reply.status(404).send({ error: "Source not found" });
      }
      return {
        ...source,
        ingestState: getLatestIngestStateForSource(source.id),
      };
    },
  );

  app.patch<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId",
    async (request, reply) => {
      const source = getSourceById(request.params.sourceId);
      if (!source) {
        return reply.status(404).send({ error: "Source not found" });
      }
      const parsed = PatchSourceLabelRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid label",
          details: parsed.error.flatten(),
        });
      }
      const updated = updateSourceLabel(source.id, parsed.data.label);
      return {
        ...updated,
        ingestState: getLatestIngestStateForSource(source.id),
      };
    },
  );

  app.delete<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId",
    async (request, reply) => {
      const source = getSourceById(request.params.sourceId);
      if (!source) {
        return reply.status(404).send({ error: "Source not found" });
      }
      const ingestState = getLatestIngestStateForSource(source.id);
      const dataset = getDatasetById(source.datasetId);
      if (ingestState === "done" && dataset) {
        try {
          await deleteChunksBySourceId(
            env,
            dataset.vectorCollectionName,
            source.id,
          );
        } catch (err) {
          return reply.status(400).send({
            error: err instanceof Error ? err.message : "Could not remove indexed chunks",
          });
        }
      }
      const datasetId = source.datasetId;
      deleteSourceBlobDir(env.DATA_DIR, source.id);
      deleteSourceById(source.id);
      if (ingestState === "done") {
        syncDatasetChunkCountFromJobs(datasetId);
      }
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId/suggest",
    async (request, reply) => {
      const source = getSourceById(request.params.sourceId);
      if (!source) {
        return reply.status(404).send({ error: "Source not found" });
      }
      try {
        return await suggestParseProfile(env, source.id);
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Suggest failed",
        });
      }
    },
  );

  app.post<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId/preview",
    async (request, reply) => {
      const source = getSourceById(request.params.sourceId);
      if (!source) {
        return reply.status(404).send({ error: "Source not found" });
      }
      const parsed = IngestPreviewRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid preview request",
          details: parsed.error.flatten(),
        });
      }
      try {
        return previewIngest(env, source.id, parsed.data.chunking);
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Preview failed",
        });
      }
    },
  );

  app.post<{ Params: { sourceId: string } }>(
    "/api/v1/sources/:sourceId/commit",
    async (request, reply) => {
      const source = getSourceById(request.params.sourceId);
      if (!source) {
        return reply.status(404).send({ error: "Source not found" });
      }
      const parsed = IngestCommitRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid commit request",
          details: parsed.error.flatten(),
        });
      }
      try {
        const result = await commitIngest(env, source.id, parsed.data.chunking);
        return {
          jobId: result.jobId,
          sourceId: source.id,
          dataset: result.dataset,
          chunkCount: result.chunkCount,
        };
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Ingest failed",
        });
      }
    },
  );
}