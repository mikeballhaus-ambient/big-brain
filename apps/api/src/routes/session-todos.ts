import type { FastifyInstance } from "fastify";
import { OwmTodoMutateSchema } from "@big-brain/shared";
import { z } from "zod";
import type { Env } from "../env.js";
import {
  ecanAssuranceProfile,
  isEcanReferenceEnabled,
} from "../ecan/p4-audit.js";
import { listOwmTodos, mutateOwmTodos } from "../ecan/owm-todo-store.js";

const SessionParamsSchema = z.object({
  sessionId: z.string().uuid(),
});

function assuranceForTodoMutate(env: Env) {
  return isEcanReferenceEnabled(env) ? ecanAssuranceProfile(env) : "baseline";
}

/** Per–chat-tab todo list (companion feature; storage shared with OWM when ECAN is on). */
export async function registerSessionTodoRoutes(
  app: FastifyInstance,
  env: Env,
) {
  app.get("/api/v1/sessions/:sessionId/todos", async (request, reply) => {
    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid session id" });
    }
    const todos = listOwmTodos(params.data.sessionId);
    return { sessionId: params.data.sessionId, todos };
  });

  app.patch("/api/v1/sessions/:sessionId/todos", async (request, reply) => {
    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid session id" });
    }
    const body = OwmTodoMutateSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: "Invalid todo mutate",
        details: body.error.flatten(),
      });
    }
    const result = mutateOwmTodos({
      sessionId: params.data.sessionId,
      body: body.data,
      assuranceProfile: assuranceForTodoMutate(env),
    });
    if (!result.ok) {
      return reply.status(400).send({
        error: result.reason,
        ...(result.missingIds ? { missingIds: result.missingIds } : {}),
      });
    }
    return {
      sessionId: params.data.sessionId,
      todos: result.todos,
      addedIds: result.addedIds,
      updatedIds: result.updatedIds,
    };
  });
}