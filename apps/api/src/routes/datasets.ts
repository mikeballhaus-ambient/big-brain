import type { FastifyInstance } from "fastify";
import { CreateDatasetRequestSchema, DeleteDatasetRequestSchema } from "@big-brain/shared";
import type { Env } from "../env.js";
import { deleteDatasetById } from "../datasets/delete-dataset.js";
import {
  createDataset,
  getDatasetById,
  listDatasets,
  syncDatasetChunkCountFromChroma,
  syncDatasetChunkCountFromJobs,
} from "../db/datasets.js";
import { listIngestJobsByDataset } from "../db/ingest-jobs.js";
import { getIngestJobById } from "../db/ingest-jobs.js";

export async function registerDatasetRoutes(app: FastifyInstance, env: Env) {
  app.get("/api/v1/datasets", async () => {
    const datasets = listDatasets();
    return { datasets };
  });

  app.get<{ Params: { id: string } }>(
    "/api/v1/datasets/:id",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      await syncDatasetChunkCountFromChroma(env, dataset.id);
      return getDatasetById(dataset.id);
    },
  );

  app.post("/api/v1/datasets", async (request, reply) => {
    const parsed = CreateDatasetRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Invalid dataset",
        details: parsed.error.flatten(),
      });
    }
    const dataset = createDataset(parsed.data);
    return reply.status(201).send(dataset);
  });

  app.get<{ Params: { id: string } }>(
    "/api/v1/datasets/:id/jobs",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      return { jobs: listIngestJobsByDataset(dataset.id) };
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/v1/datasets/:id",
    async (request, reply) => {
      const dataset = getDatasetById(request.params.id);
      if (!dataset) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      const parsed = DeleteDatasetRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: "confirmName is required" });
      }
      if (parsed.data.confirmName !== dataset.name) {
        return reply.status(400).send({
          error: "Confirmation name does not match this dataset",
        });
      }
      const ok = await deleteDatasetById(env, dataset.id);
      if (!ok) {
        return reply.status(404).send({ error: "Dataset not found" });
      }
      return { deleted: true as const, id: dataset.id };
    },
  );
}

export async function registerIngestJobRoutes(app: FastifyInstance) {
  app.get<{ Params: { jobId: string } }>(
    "/api/v1/jobs/:jobId",
    async (request, reply) => {
      const job = getIngestJobById(request.params.jobId);
      if (!job) {
        return reply.status(404).send({ error: "Job not found" });
      }
      return job;
    },
  );
}