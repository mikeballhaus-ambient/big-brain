/**
 * POST /api/v1/chat/stream and return parsed `done` event (or throw).
 */
export async function chatStreamDone(apiBase, body, timeoutMs = 120_000) {
  const res = await fetch(`${apiBase}/api/v1/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`chat/stream ${res.status}: ${text.slice(0, 500)}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let donePayload = null;
  let errorMessage = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split("\n\n");
    buf = parts.pop() ?? "";
    for (const part of parts) {
      for (const line of part.split("\n")) {
        if (!line.startsWith("data: ")) continue;
        const raw = line.slice(6);
        let evt;
        try {
          evt = JSON.parse(raw);
        } catch {
          continue;
        }
        if (evt.type === "done") donePayload = evt;
        if (evt.type === "error") errorMessage = evt.message;
      }
    }
  }

  if (errorMessage) throw new Error(errorMessage);
  if (!donePayload) throw new Error("SSE stream ended without done event");
  return donePayload;
}