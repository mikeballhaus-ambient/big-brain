import type { StoredChatMessage } from "@/db/chat-db";

function assistantWealth(m: StoredChatMessage): number {
  let score = 0;
  if (m.content.trim().length > 0) score += 4;
  if (m.planeManifest) score += 8;
  if (m.toolActivity && m.toolActivity.length > 0) score += 2;
  if (m.pendingReply === true) score -= 16;
  return score;
}

function pickRicherAssistant(
  a: StoredChatMessage,
  b: StoredChatMessage,
): StoredChatMessage {
  const rich = assistantWealth(a) >= assistantWealth(b) ? a : b;
  const poor = rich === a ? b : a;
  return {
    ...poor,
    ...rich,
    content: rich.content.trim() ? rich.content : poor.content,
    planeManifest: rich.planeManifest ?? poor.planeManifest,
    toolActivity: rich.toolActivity?.length
      ? rich.toolActivity
      : poor.toolActivity,
    pendingReply:
      rich.planeManifest ||
      rich.content.trim() ||
      rich.toolActivity?.length
        ? undefined
        : rich.pendingReply ?? poor.pendingReply,
  };
}

/** Merge Dexie thread with in-memory snapshot so a stale unmount flush cannot wipe a finished turn. */
export function mergeStoredMessageLists(
  existing: StoredChatMessage[],
  incoming: StoredChatMessage[],
): StoredChatMessage[] {
  const byId = new Map<string, StoredChatMessage>();
  for (const m of existing) byId.set(m.id, m);
  for (const m of incoming) {
    const prev = byId.get(m.id);
    if (prev && prev.role === "assistant" && m.role === "assistant") {
      byId.set(m.id, pickRicherAssistant(prev, m));
    } else {
      byId.set(m.id, m);
    }
  }

  const order: string[] = [];
  const seen = new Set<string>();
  for (const m of incoming) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      order.push(m.id);
    }
  }
  for (const m of existing) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      order.push(m.id);
    }
  }
  return order.map((id) => byId.get(id)!);
}