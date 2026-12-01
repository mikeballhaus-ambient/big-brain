import type {
  ChatMessage,
  ChatStreamEvent,
  NcpBenchArm,
  RagHit,
} from "@big-brain/shared";

export type { ChatStreamEvent };

export async function streamChat(
  messages: ChatMessage[],
  onEvent: (event: ChatStreamEvent) => void,
  signal?: AbortSignal,
  options?: {
    useRag?: boolean;
    datasetIds?: string[];
    mcpServerIds?: string[];
    useTools?: boolean;
    ecanSessionId?: string;
    ncpBenchArm?: NcpBenchArm;
  },
): Promise<{ httpStatus: number | null; errorMessage?: string }> {
  const res = await fetch("/api/v1/chat/stream", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({
      messages,
      useRag: options?.useRag ?? true,
      datasetIds: options?.datasetIds ?? [],
      mcpServerIds: options?.mcpServerIds,
      useTools: options?.useTools,
      ecanSessionId: options?.ecanSessionId,
      ...(options?.ncpBenchArm ? { ncpBenchArm: options.ncpBenchArm } : {}),
    }),
    signal,
  });

  if (!res.ok) {
    let message = `Chat failed (${res.status})`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) message = err.error;
    } catch {
      /* empty */
    }
    onEvent({ type: "error", message });
    return { httpStatus: res.status, errorMessage: message };
  }

  if (!res.body) {
    onEvent({ type: "error", message: "No response body" });
    return { httpStatus: res.status, errorMessage: "No response body" };
  }

  const decoder = new TextDecoder();
  let buffer = "";
  const reader = res.body.getReader();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload) continue;
      try {
        const event = JSON.parse(payload) as ChatStreamEvent;
        if (
          event.type === "token" ||
          event.type === "rag_hits" ||
          event.type === "tool_call_start" ||
          event.type === "tool_call_done" ||
          event.type === "tool_error" ||
          event.type === "done" ||
          event.type === "error"
        ) {
          onEvent(event);
        }
      } catch {
        /* skip malformed */
      }
    }
  }
  return { httpStatus: null };
}

export type { RagHit };