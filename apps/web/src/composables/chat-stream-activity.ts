import { reactive } from "vue";

/** In-flight assistant replies keyed by chat session (survives ChatView unmount). */
export type ActiveChatStream = {
  assistantId: string;
  content: string;
};

export const activeChatStreams = reactive<Record<string, ActiveChatStream>>({});

export function getActiveChatStream(sessionId: string): ActiveChatStream | undefined {
  return activeChatStreams[sessionId];
}

export function startActiveChatStream(sessionId: string, assistantId: string): void {
  activeChatStreams[sessionId] = { assistantId, content: "" };
}

export function appendActiveChatStreamToken(sessionId: string, delta: string): void {
  const row = activeChatStreams[sessionId];
  if (row) row.content += delta;
}

export function finishActiveChatStream(sessionId: string): void {
  delete activeChatStreams[sessionId];
}