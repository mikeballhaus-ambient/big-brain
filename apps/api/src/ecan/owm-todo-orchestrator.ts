import type { EcanAssuranceProfile } from "@big-brain/shared";
import { mutateOwmTodos } from "./owm-todo-store.js";
import { peekNextOwmTurnIndex } from "./owm-store.js";

const REMIND_RE =
  /\b(?:remind\s+me\s+to|todo:)\s+(.+?)(?:\.|$)/i;

/** Seed todos from simple orchestrator rules before OWM commit (no LLM). */
export function orchestratorTodosFromUserMessage(input: {
  sessionId: string;
  lastUser: string;
  assuranceProfile: EcanAssuranceProfile;
}): string[] {
  const match = input.lastUser.match(REMIND_RE);
  if (!match?.[1]?.trim()) return [];
  const title = match[1].trim().slice(0, 500);
  const turnIndex = Math.max(0, peekNextOwmTurnIndex(input.sessionId) - 1);
  const result = mutateOwmTodos({
    sessionId: input.sessionId,
    body: { add: [{ title }], provenance: "orchestrator" },
    assuranceProfile: input.assuranceProfile,
    turnIndex,
  });
  if (!result.ok) return [];
  return result.addedIds;
}