import type { FastifyInstance } from "fastify";
import { CompanionPatchRequestSchema } from "@big-brain/shared";
import type { Env } from "../env.js";
import { getCompanion, patchCompanion } from "../companion-store.js";
import { getCompanionSummary } from "../companion-summary.js";

export async function registerCompanionRoutes(app: FastifyInstance, env: Env) {
  app.get("/api/v1/companion", async () => getCompanion(env));

  app.get("/api/v1/companion/summary", async () => getCompanionSummary(env));

  app.patch("/api/v1/companion", async (request, reply) => {
    const parsed = CompanionPatchRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Invalid companion patch",
        details: parsed.error.flatten(),
      });
    }
    return patchCompanion(env, parsed.data);
  });
}