import type { SessionDelegationRequest } from "@big-brain/shared";
import type { Env } from "../env.js";
import { auditDelegationTaskBrief } from "./delegation-brief-audit.js";
import { auditSessionDelegationRequest } from "./delegation-audit.js";
import { getEffectiveSubAgentPolicy } from "./sub-agent-policy-effective.js";
import { listOwmTodos } from "./owm-todo-store.js";
import { countActiveDelegationsForParent } from "../session-delegation-store.js";

export type DelegationGateResult =
  | { ok: true; normalized: SessionDelegationRequest }
  | { ok: false; reason: string; riskCode?: string };

function normalizeTitle(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

export function auditDelegationGate(
  env: Env,
  body: SessionDelegationRequest,
): DelegationGateResult {
  const policy = getEffectiveSubAgentPolicy(env);
  let request: SessionDelegationRequest = { ...body };

  if (policy.gateEnabled) {
    const brief = auditDelegationTaskBrief(
      request.taskBrief,
      policy.briefGateLevel,
      policy.blockedBriefPatterns ?? [],
    );
    if (!brief.ok) {
      return { ok: false, reason: brief.reason, riskCode: brief.riskCode };
    }
  }

  if (
    policy.maxChildTurnsCap > 0 &&
    (request.maxChildTurns ?? 3) > policy.maxChildTurnsCap
  ) {
    return {
      ok: false,
      reason: `maxChildTurns exceeds policy cap ${policy.maxChildTurnsCap}`,
      riskCode: "max_turns",
    };
  }

  const active = countActiveDelegationsForParent(request.parentSessionId);
  if (
    policy.maxActiveDelegationsPerParent > 0 &&
    active >= policy.maxActiveDelegationsPerParent
  ) {
    return {
      ok: false,
      reason: `Too many active delegations for parent session (max ${policy.maxActiveDelegationsPerParent})`,
      riskCode: "parent_quota",
    };
  }

  if (policy.requireChildProgramTemplate && !request.childProgramTemplateId) {
    request = {
      ...request,
      childProgramTemplateId: policy.defaultChildProgramTemplateId,
    };
  }

  if (policy.requireChildProgramTemplate && !request.childProgramTemplateId) {
    return {
      ok: false,
      reason: "childProgramTemplateId required by sub-agent policy",
      riskCode: "missing_template",
    };
  }

  if (
    request.childProgramTemplateId &&
    policy.allowedChildTemplateIds?.length
  ) {
    if (!policy.allowedChildTemplateIds.includes(request.childProgramTemplateId)) {
      return {
        ok: false,
        reason: `Child template ${request.childProgramTemplateId} not in policy allowlist`,
        riskCode: "template_allowlist",
      };
    }
  }

  if (policy.requireTodoTitleMatch && request.todoId) {
    const todos = listOwmTodos(request.parentSessionId);
    const todo = todos.find((t) => t.id === request.todoId);
    if (!todo) {
      return {
        ok: false,
        reason: "todoId not found on parent session",
        riskCode: "todo_missing",
      };
    }
    const title = normalizeTitle(todo.title);
    const brief = normalizeTitle(request.taskBrief);
    if (!brief.includes(title) && title.length > 3) {
      return {
        ok: false,
        reason:
          "taskBrief must include linked todo title (policy requireTodoTitleMatch)",
        riskCode: "todo_mismatch",
      };
    }
  }

  const catalogAudit = auditSessionDelegationRequest(env, request);
  if (!catalogAudit.ok) {
    return {
      ok: false,
      reason: catalogAudit.reason,
      riskCode: "catalog_audit",
    };
  }

  return { ok: true, normalized: request };
}