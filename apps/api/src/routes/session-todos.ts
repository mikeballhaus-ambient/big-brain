import type { FastifyInstance } from "fastify";
import { OwmTodoMutateSchema } from "@big-brain/shared";
import { z } from "zod";
import type { Env } from "../env.js";
import {
  ecanAssurancePolicy,
  isEcanReferenceEnabled,
} from "../ecan/p4-audit.js";
import { resolveBbOwmContext } from "../ecan/bb-owm-session-scope.js";
import { syncBbOwmTodosFromHost } from "../ecan/bb-owm-todo-sync.js";
import { peekNextOwmTurnIndex } from "../ecan/owm-store.js";
import {
  ensureHostPartitionMigrated,
  listHostTodos,
  mutateHostTodos,
  normalizeTodoMutatePayload,
} from "../session-todos/host-todo-store.js";

const SessionParamsSchema = z.object({
  sessionId: z.string().uuid(),
});

function assuranceForTodoMutate(env: Env) {
  return isEcanReferenceEnabled(env)
    ? ecanAssurancePolicy(env)
    : "baseline";
}

/** Per–chat-tab todo list (host SoT; OWM mirror via sync). */
export async function registerSessionTodoRoutes(
  app: FastifyInstance,
  env: Env,
) {
  app.get("/api/v1/sessions/:sessionId/todos", async (request, reply) => {
    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid session id" });
    }
    const ctx = resolveBbOwmContext(params.data.sessionId);
    ensureHostPartitionMigrated(ctx.owmSessionId, ctx.agentScope);
    const todos = listHostTodos(ctx.owmSessionId, ctx.agentScope);
    return {
      sessionId: params.data.sessionId,
      owmSessionId: ctx.owmSessionId,
      agentScope: ctx.agentScope,
      todos,
    };
  });

  app.patch("/api/v1/sessions/:sessionId/todos", async (request, reply) => {
    const params = SessionParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid session id" });
    }
    const body = OwmTodoMutateSchema.safeParse(
      normalizeTodoMutatePayload(request.body),
    );
    if (!body.success) {
      return reply.status(400).send({
        error: "Invalid todo mutate",
        details: body.error.flatten(),
      });
    }
    const ctx = resolveBbOwmContext(params.data.sessionId);
    ensureHostPartitionMigrated(ctx.owmSessionId, ctx.agentScope);
    const turnIndex = Math.max(
      0,
      peekNextOwmTurnIndex(ctx.owmSessionId, ctx.agentScope) - 1,
    );
    const result = mutateHostTodos({
      owmSessionId: ctx.owmSessionId,
      agentScope: ctx.agentScope,
      body: body.data,
      turnIndex,
    });
    if (!result.ok) {
      return reply.status(400).send({
        error: result.reason,
        ...(result.missingIds ? { missingIds: result.missingIds } : {}),
      });
    }

    const mutated =
      (result.addedIds?.length ?? 0) > 0 || (result.updatedIds?.length ?? 0) > 0;
    if (mutated) {
      syncBbOwmTodosFromHost({
        owmSessionId: ctx.owmSessionId,
        agentScope: ctx.agentScope,
        assuranceProfile: assuranceForTodoMutate(env),
        turnIndex,
      });
    }

    return {
      sessionId: params.data.sessionId,
      owmSessionId: ctx.owmSessionId,
      agentScope: ctx.agentScope,
      todos: result.todos,
      addedIds: result.addedIds,
      updatedIds: result.updatedIds,
    };
  });
}
