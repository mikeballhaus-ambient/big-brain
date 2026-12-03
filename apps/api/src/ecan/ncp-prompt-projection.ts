import type { ChatMessage, EcanAssuranceProfile } from "@big-brain/shared";
import {
  OWM_CURRENT_USER_DIVIDER,
  buildOwmProjectionBlock,
} from "@big-brain/shared";
import type { PromptProjectionMode } from "./ncp-bench.js";
import { listOwmCheckpoints } from "./owm-read.js";
import { recordOwmRollupIfNew } from "./owm-rollup-store.js";
import { loadNeuralMemoryHintsForProjection } from "./owm-projection-hints.js";

export function formatOwmBlockForProfile(
  sessionId: string,
  assuranceProfile: EcanAssuranceProfile,
  limit = 64,
): string {
  const checkpoints = listOwmCheckpoints(sessionId, limit);
  const neuralMemoryHints = loadNeuralMemoryHintsForProjection(sessionId);
  const built = buildOwmProjectionBlock(checkpoints, {
    assuranceProfile,
    ...(neuralMemoryHints.todos || neuralMemoryHints.ledgerPointers
      ? { neuralMemoryHints }
      : {}),
  });
  if (built.rollup) {
    recordOwmRollupIfNew(sessionId, built.rollup);
  }
  return built.block;
}

/**
 * Arm **ecan** / **b**: replace transcript with OWM summary + latest user turn.
 * Arm **c** / **a**: pass full client history (naive cumulative prefill baseline).
 */
export function projectMessagesForNcp(
  mode: PromptProjectionMode,
  sessionId: string | undefined,
  messages: ChatMessage[],
  assuranceProfile: EcanAssuranceProfile = "standard",
): ChatMessage[] {
  if (mode === "full_history") {
    return messages;
  }
  if (!sessionId) {
    return messages;
  }

  const system = messages.filter((m) => m.role === "system");
  const convo = messages.filter((m) => m.role !== "system");
  let lastUser = "";
  for (let i = convo.length - 1; i >= 0; i--) {
    if (convo[i]!.role === "user") {
      lastUser = convo[i]!.content;
      break;
    }
  }
  if (!lastUser) {
    return messages;
  }

  const block = formatOwmBlockForProfile(sessionId, assuranceProfile, 64).trim();
  const userContent = block
    ? `${block}${OWM_CURRENT_USER_DIVIDER}${lastUser}`
    : lastUser;
  const owmUser: ChatMessage = {
    role: "user",
    content: userContent,
  };
  return [...system, owmUser];
}