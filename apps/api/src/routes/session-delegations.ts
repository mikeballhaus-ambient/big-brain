import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  SessionDelegationBindSchema,
  SessionDelegationCompleteSchema,
  SessionDelegationRequestSchema,
} from "@big-brain/shared";
import type { Env } from "../env.js";
import { auditDelegationGate } from "../ecan/delegation-gate.js";
import { createDelegationAndNotify } from "../ecan/delegation-create.js";
import {
  getDelegationJudgeHold,
  createDelegationJudgeHold,
  listPendingDelegationHolds,
  resolveDelegationJudgeHold,
} from "../ecan/delegation-hold-store.js";
import {
  isDelegationLlmJudgeEnabled,
  judgeDelegationRequest,
} from "../ecan/delegation-llm-judge.js";
import { getEffectiveSubAgentPolicy } from "../ecan/sub-agent-policy-effective.js";
import {
  bindChildSession,
  completeSessionDelegation,
  getSessionDelegation,
  listSessionDelegations,
} from "../session-delegation-store.js";
import { broadcast } from "../ws/hub.js";
import { appendOwmLedgerEvent } from "../ecan/owm-ledger-store.js";

const IdParamsSchema = z.object({ id: z.string().uuid() });

const ListQuerySchema = z.object({
  parentSessionId: z.string().uuid().optional(),
  childSessionId: z.string().uuid().optional(),
});

/** Sub-session delegation — companion feature; ECAN adds audit when reference is on. */
export async function registerSessionDelegationRoutes(
  app: FastifyInstance,
  env: Env,
) {
  app.get("/api/v1/sessions/delegations/policy", async () => {
    return { policy: getEffectiveSubAgentPolicy(env) };
  });

  app.post("/api/v1/sessions/delegations", async (request, reply) => {
    const body = SessionDelegationRequestSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        error: "Invalid delegation request",
        details: body.error.flatten(),
      });
    }
    const gate = auditDelegationGate(env, body.data);
    if (!gate.ok) {
      return reply.status(400).send({
        error: gate.reason,
        riskCode: gate.riskCode,
      });
    }

    if (isDelegationLlmJudgeEnabled(env)) {
      const judge = await judgeDelegationRequest(env, gate.normalized);
      appendOwmLedgerEvent({
        sessionId: gate.normalized.parentSessionId,
        turnIndex: 0,
        eventType: "delegation_judge",
        payload: {
          title: gate.normalized.title,
          verdict: judge.verdict,
          grounded: judge.grounded,
          rationale: judge.rationale,
        },
      });

      if (judge.verdict === "deny") {
        createDelegationJudgeHold({
          request: gate.normalized,
          judge,
          status: "denied",
        });
        return reply.status(403).send({
          error: "Delegation blocked by LLM judge",
          riskCode: "judge_deny",
          judge,
        });
      }

      if (judge.verdict === "human_review") {
        const hold = createDelegationJudgeHold({
          request: gate.normalized,
          judge,
          status: "pending_human_review",
        });
        broadcast("system", "delegation.judge_hold", {
          holdId: hold.id,
          parentSessionId: hold.parentSessionId,
          title: hold.title,
          taskBrief: hold.taskBrief,
          verdict: hold.verdict,
          rationale: hold.rationale,
        });
        return reply.status(202).send({
          status: "pending_human_review",
          hold,
          judge,
        });
      }
    }

    const delegation = createDelegationAndNotify(gate.normalized);
    return { delegation };
  });

  app.get("/api/v1/sessions/delegations/holds", async (request, reply) => {
    const q = ListQuerySchema.safeParse(request.query);
    if (!q.success || !q.data.parentSessionId) {
      return reply
        .status(400)
        .send({ error: "Provide parentSessionId query param" });
    }
    const holds = listPendingDelegationHolds(q.data.parentSessionId);
    return { parentSessionId: q.data.parentSessionId, holds };
  });

  app.post(
    "/api/v1/sessions/delegations/holds/:id/approve",
    async (request, reply) => {
      const params = IdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid hold id" });
      }
      const hold = getDelegationJudgeHold(params.data.id);
      if (!hold || hold.status !== "pending_human_review") {
        return reply.status(404).send({ error: "Hold not found or not pending" });
      }
      const gate = auditDelegationGate(env, hold.request);
      if (!gate.ok) {
        return reply.status(400).send({
          error: gate.reason,
          riskCode: gate.riskCode,
        });
      }
      resolveDelegationJudgeHold(params.data.id, "approved");
      const delegation = createDelegationAndNotify(gate.normalized);
      appendOwmLedgerEvent({
        sessionId: hold.parentSessionId,
        turnIndex: 0,
        eventType: "delegation_judge_approved",
        payload: { holdId: hold.id, delegationId: delegation.id },
      });
      return { delegation, holdId: hold.id };
    },
  );

  app.post(
    "/api/v1/sessions/delegations/holds/:id/reject",
    async (request, reply) => {
      const params = IdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid hold id" });
      }
      const hold = getDelegationJudgeHold(params.data.id);
      if (!hold || hold.status !== "pending_human_review") {
        return reply.status(404).send({ error: "Hold not found or not pending" });
      }
      const updated = resolveDelegationJudgeHold(params.data.id, "rejected");
      appendOwmLedgerEvent({
        sessionId: hold.parentSessionId,
        turnIndex: 0,
        eventType: "delegation_judge_rejected",
        payload: { holdId: hold.id },
      });
      return { hold: updated };
    },
  );

  app.get("/api/v1/sessions/delegations", async (request, reply) => {
    const query = ListQuerySchema.safeParse(request.query);
    if (!query.success || (!query.data.parentSessionId && !query.data.childSessionId)) {
      return reply
        .status(400)
        .send({ error: "Provide parentSessionId or childSessionId" });
    }
    const delegations = listSessionDelegations(query.data);
    return { delegations };
  });

  app.get("/api/v1/sessions/delegations/:id", async (request, reply) => {
    const params = IdParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid delegation id" });
    }
    const delegation = getSessionDelegation(params.data.id);
    if (!delegation) {
      return reply.status(404).send({ error: "Delegation not found" });
    }
    return { delegation };
  });

  app.patch("/api/v1/sessions/delegations/:id", async (request, reply) => {
    const params = IdParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.status(400).send({ error: "Invalid delegation id" });
    }
    const body = SessionDelegationBindSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({ error: "Invalid bind payload" });
    }
    const result = bindChildSession(params.data.id, body.data.childSessionId);
    if (!result.ok) {
      return reply.status(400).send({ error: result.reason });
    }
    return { delegation: result.delegation };
  });

  app.post(
    "/api/v1/sessions/delegations/:id/complete",
    async (request, reply) => {
      const params = IdParamsSchema.safeParse(request.params);
      if (!params.success) {
        return reply.status(400).send({ error: "Invalid delegation id" });
      }
      const body = SessionDelegationCompleteSchema.safeParse(request.body);
      if (!body.success) {
        return reply.status(400).send({
          error: "Invalid completion payload",
          details: body.error.flatten(),
        });
      }
      const result = completeSessionDelegation(params.data.id, body.data);
      if (!result.ok) {
        return reply.status(400).send({ error: result.reason });
      }
      broadcast("system", "delegation.completed", {
        delegationId: result.delegation.id,
        parentSessionId: result.delegation.parentSessionId,
        childSessionId: result.delegation.childSessionId,
        status: result.delegation.status,
        resultSummary: result.delegation.resultSummary,
      });
      return { delegation: result.delegation };
    },
  );
}