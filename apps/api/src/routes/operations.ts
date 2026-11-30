import type { FastifyInstance } from "fastify";
import { OperationStatusSchema } from "@big-brain/shared";
import { getOperation } from "../operations/registry.js";

export async function registerOperationRoutes(app: FastifyInstance) {
  app.get("/api/v1/operations/:operationId", async (request, reply) => {
    const { operationId } = request.params as { operationId: string };
    const op = getOperation(operationId);
    if (!op) {
      return reply.status(404).send({ error: "Operation not found" });
    }
    return OperationStatusSchema.parse(op);
  });
}