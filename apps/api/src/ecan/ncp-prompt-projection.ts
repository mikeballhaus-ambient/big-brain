import type { ChatMessage, EcanAssuranceProfile } from "@big-brain/shared";
import { buildOwmProjectionBlock } from "@big-brain/shared";
import type { PromptProjectionMode } from "./ncp-bench.js";
import { listOwmCheckpoints } from "./owm-read.js";
import { recordOwmRollupIfNew } from "./owm-rollup-store.js";

export function formatOwmBlockForProfile(
  sessionId: string,
  assuranceProfile: EcanAssuranceProfile,
  limit = 64,
): string {
  const checkpoints = listOwmCheckpoints(sessionId, limit);
  const built = buildOwmProjectionBlock(checkpoints, { assuranceProfile });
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

  const owmUser: ChatMessage = {
    role: "user",
    content: `${formatOwmBlockForProfile(sessionId, assuranceProfile)}\n\n---\nCurrent user message:\n${lastUser}`,
  };
  return [...system, owmUser];
}