import type { ChatMessage } from "@big-brain/shared";
import {
  OWM_CURRENT_USER_DIVIDER,
  buildChecklistPrimacyLead,
  buildOwmProjectionBlock,
  projectMessagesForOwm,
} from "@big-brain/shared";
import type { PromptProjectionMode } from "./ncp-bench.js";
import { listOwmCheckpoints } from "./owm-read.js";
import { recordOwmRollupIfNew } from "./owm-rollup-store.js";
import { loadNeuralMemoryHintsForProjection } from "./owm-projection-hints.js";
import { resolveBbOwmContext } from "./bb-owm-session-scope.js";

export function formatOwmBlockForProfile(
  chatTabSessionId: string,
  assuranceProfile: string,
  limit = 64,
): string {
  const ctx = resolveBbOwmContext(chatTabSessionId);
  const checkpoints = listOwmCheckpoints(
    ctx.owmSessionId,
    limit,
    ctx.agentScope,
  );
  const neuralMemoryHints = loadNeuralMemoryHintsForProjection(chatTabSessionId);
  const built = buildOwmProjectionBlock(checkpoints, {
    assuranceProfile,
    ...(neuralMemoryHints.todos || neuralMemoryHints.ledgerPointers
      ? { neuralMemoryHints }
      : {}),
  });
  if (built.rollup) {
    recordOwmRollupIfNew(ctx.owmSessionId, built.rollup);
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
  assuranceProfile: string = "standard",
): ChatMessage[] {
  if (mode === "full_history") {
    return messages;
  }
  if (!sessionId) {
    return messages;
  }

  const neuralMemoryHints = loadNeuralMemoryHintsForProjection(sessionId);
  const block = formatOwmBlockForProfile(sessionId, assuranceProfile, 64).trim();

  let checklistLead = "";
  if (neuralMemoryHints.todos?.length) {
    const open = neuralMemoryHints.todos.filter(
      (t) => t.status !== "done" && t.status !== "cancelled",
    );
    if (open.length > 0) {
      checklistLead = buildChecklistPrimacyLead({
        todos: neuralMemoryHints.todos,
        todoToolName: "todo_list",
        hostPrefix: "[Companion]",
      });
    }
  }

  const projected = projectMessagesForOwm({
    messages: messages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
    projectionBlock: block,
    checklistLead: checklistLead || undefined,
    agentInteractionType: "chat",
    preserveLastToolTurn: true,
  });

  // Ensure divider matches BB/chat-prompt-debug extract when block present.
  if (projected.hadProjection && projected.lastUser && block) {
    const system = projected.messages.filter((m) => m.role === "system");
    const nonSystem = projected.messages.filter((m) => m.role !== "system");
    // projectMessagesForOwm already composed user content; keep as-is unless empty
    if (nonSystem.length === 0) {
      return [
        ...system.map((m) => ({
          role: m.role as ChatMessage["role"],
          content: m.content ?? "",
        })),
        {
          role: "user",
          content: `${block}${OWM_CURRENT_USER_DIVIDER}${projected.lastUser}`,
        },
      ];
    }
  }

  return projected.messages.map((m) => ({
    role: m.role as ChatMessage["role"],
    content: m.content ?? "",
  }));
}
