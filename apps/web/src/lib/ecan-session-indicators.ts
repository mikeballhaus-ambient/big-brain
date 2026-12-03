import type { EcanSessionIndicatorsContext, PlaneManifest } from "@big-brain/shared";
import {
  computeFallbackCounterfactualTokens,
  formatSessionRiskMicroLabel,
  formatSessionSavingsMicroLabel,
  rollupSessionEcanIndicators,
  sessionHasIndicatorSignals,
} from "@big-brain/shared";
import type { ChatSessionRecord, StoredChatMessage } from "@/db/chat-db";

export function manifestsFromSessionMessages(
  messages: StoredChatMessage[],
): PlaneManifest[] {
  return messages
    .filter((m) => m.role === "assistant" && m.planeManifest)
    .map((m) => m.planeManifest!);
}

export function sessionIndicatorsContext(
  session: ChatSessionRecord,
  ncpBenchmarkMode?: boolean,
): EcanSessionIndicatorsContext {
  return {
    preTurnAuditFailures: session.ecanPreTurnAuditFailures,
    delegationScopesLocked: session.delegationMeta?.scopesLocked === true,
    ncpBenchArm: session.ncpBenchArm,
    ncpBenchmarkMode,
  };
}

export function sessionIndicatorsFromRecord(
  session: ChatSessionRecord,
  ncpBenchmarkMode?: boolean,
) {
  const manifests = manifestsFromSessionMessages(session.messages);
  const context = sessionIndicatorsContext(session, ncpBenchmarkMode);
  return rollupSessionEcanIndicators(manifests, context);
}

export function sessionTabMicroLabels(
  session: ChatSessionRecord,
  ncpBenchmarkMode?: boolean,
): { savings: string | null; risk: string } | null {
  const context = sessionIndicatorsContext(session, ncpBenchmarkMode);
  const rollup = sessionIndicatorsFromRecord(session, ncpBenchmarkMode);
  if (!sessionHasIndicatorSignals(rollup.assistantTurns, context)) {
    return null;
  }
  return {
    savings: formatSessionSavingsMicroLabel(rollup, context),
    risk: formatSessionRiskMicroLabel(rollup, context),
  };
}

export function priorManifestsForMessage(
  messages: StoredChatMessage[],
  messageId: string,
): PlaneManifest[] {
  const out: PlaneManifest[] = [];
  for (const m of messages) {
    if (m.id === messageId) break;
    if (m.role === "assistant" && m.planeManifest) {
      out.push(m.planeManifest);
    }
  }
  return out;
}

/** Assistant manifests from session start through this message (inclusive). */
export function manifestsThroughMessage(
  messages: StoredChatMessage[],
  messageId: string,
): PlaneManifest[] {
  const out: PlaneManifest[] = [];
  for (const m of messages) {
    if (m.role === "assistant" && m.planeManifest) {
      out.push(m.planeManifest);
    }
    if (m.id === messageId) break;
  }
  return out;
}

export function userMessageCountBefore(
  messages: StoredChatMessage[],
  messageId: string,
): number {
  let n = 0;
  for (const m of messages) {
    if (m.id === messageId) break;
    if (m.role === "user") n += 1;
  }
  return n;
}

export function turnSavingsOptionsForMessage(
  messages: StoredChatMessage[],
  message: StoredChatMessage,
): { fallbackCounterfactualTokens: number | null } {
  if (!message.planeManifest) {
    return { fallbackCounterfactualTokens: null };
  }
  const prior = priorManifestsForMessage(messages, message.id);
  const userCount =
    message.planeManifest.promptMessageCount ??
    Math.max(1, userMessageCountBefore(messages, message.id));
  return {
    fallbackCounterfactualTokens: computeFallbackCounterfactualTokens(
      prior,
      userCount,
    ),
  };
}