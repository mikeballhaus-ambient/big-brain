import type { FastifyInstance } from "fastify";
import { FeedSourceRequestSchema } from "@big-brain/shared";
import type { Env } from "../env.js";
import { fetchFeedSnapshot } from "../acquire/feed-snapshot.js";
import { normalizeApiRequestHeaders } from "../acquire/api-request-headers.js";
import { getDatasetById } from "../db/datasets.js";
import {
  insertFeedSource,
  markSourceExtractReady,
} from "../db/sources.js";
import { writeExtractArtifact } from "../lib/blobs.js";

export async function registerFeedSourceRoutes(app: FastifyInstance, env: Env) {
  const fetchOpts = () => ({
    allowHttp: env.ALLOW_HTTP_URL_FETCH,
    allowlistHosts: env.URL_FETCH_ALLOWLIST_HOSTS,
    maxBytes: env.URL_FETCH_MAX_BYTES,
    timeoutMs: env.URL_FETCH_TIMEOUT_MS,
    maxRedirects: env.URL_FETCH_MAX_REDIRECTS,
  });

  app.post<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sources/feed/preview",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const parsed = FeedSourceRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid feed source request",
          details: parsed.error.flatten(),
        });
      }
      try {
        const { label: _label, authorization, headers: rawHeaders, ...config } =
          parsed.data;
        const headers = normalizeApiRequestHeaders(rawHeaders, authorization);
        const fetched = await fetchFeedSnapshot(
          { ...config, headers },
          fetchOpts(),
        );
        const sample = fetched.text.slice(0, env.URL_PREVIEW_SAMPLE_CHARS);
        return {
          url: parsed.data.url,
          finalUrl: fetched.finalUrl,
          charCount: fetched.text.length,
          sample,
          entryCount: fetched.entryCount,
          feedTitle: fetched.feedTitle,
          feedFormat: fetched.feedFormat,
        };
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Feed snapshot failed",
        });
      }
    },
  );

  app.post<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/sources/feed",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const parsed = FeedSourceRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid feed source request",
          details: parsed.error.flatten(),
        });
      }
      const { label, authorization, headers: rawHeaders, ...config } = parsed.data;
      const headers = normalizeApiRequestHeaders(rawHeaders, authorization);
      try {
        const fetched = await fetchFeedSnapshot(
          { ...config, headers },
          fetchOpts(),
        );
        const source = insertFeedSource({
          datasetId: dataset.id,
          label:
            label ??
            fetched.feedTitle ??
            (new URL(fetched.finalUrl).pathname.replace(/^\//, "") || "Feed"),
          url: parsed.data.url,
          finalUrl: fetched.finalUrl,
          bytes: Buffer.byteLength(fetched.text, "utf8"),
          feedConfig: {
            maxEntries: config.maxEntries,
            ...(headers.length > 0 ? { headers } : {}),
            feedFormat: fetched.feedFormat,
          },
        });
        const storageKey = writeExtractArtifact(env.DATA_DIR, source.id, fetched.text);
        const ready = markSourceExtractReady(source.id, storageKey);
        return reply.status(201).send(ready);
      } catch (err) {
        return reply.status(400).send({
          error: err instanceof Error ? err.message : "Feed snapshot failed",
        });
      }
    },
  );
}