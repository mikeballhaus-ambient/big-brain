import { reactive } from "vue";

/** In-flight assistant replies keyed by chat session (survives ChatView unmount). */
export type ActiveChatStream = {
  assistantId: string;
  content: string;
  /** Monotonic id so a prior turn's cleanup cannot clear a newer stream. */
  generation: number;
};

export const activeChatStreams = reactive<Record<string, ActiveChatStream>>({});

let nextStreamGeneration = 0;

export function getActiveChatStream(sessionId: string): ActiveChatStream | undefined {
  return activeChatStreams[sessionId];
}

export function startActiveChatStream(
  sessionId: string,
  assistantId: string,
): number {
  const generation = ++nextStreamGeneration;
  activeChatStreams[sessionId] = { assistantId, content: "", generation };
  return generation;
}

export function appendActiveChatStreamToken(sessionId: string, delta: string): void {
  const row = activeChatStreams[sessionId];
  if (row) row.content += delta;
}

/** Drop stream only when `generation` still matches (guards aborted prior turns). */
export function finishActiveChatStream(
  sessionId: string,
  generation?: number,
): void {
  const row = activeChatStreams[sessionId];
  if (!row) return;
  if (generation !== undefined && row.generation !== generation) return;
  delete activeChatStreams[sessionId];
}