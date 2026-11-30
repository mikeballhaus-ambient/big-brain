export type SseProgress = {
  phase?: string;
  message?: string;
  step?: { current: number; total: number };
  percent?: number;
};

/**
 * POST with Accept: text/event-stream — progress events until a terminal `done` or `error` event.
 */
export class VoiceJobCancelledError extends Error {
  readonly payload?: Record<string, unknown>;

  constructor(message = "Job stopped", payload?: Record<string, unknown>) {
    super(message);
    this.name = "VoiceJobCancelledError";
    this.payload = payload;
  }
}

export async function postJsonOrSse<T extends Record<string, unknown>>(
  url: string,
  body: unknown,
  onProgress?: (event: SseProgress) => void,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
    },
    body: JSON.stringify(body),
    signal,
  });

  const contentType = res.headers.get("content-type") ?? "";

  if (!contentType.includes("text/event-stream")) {
    const json = (await res.json()) as T & { error?: string };
    if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
    return json;
  }

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(text.slice(0, 300) || `Request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: T | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      for (const line of chunk.split("\n")) {
        if (!line.startsWith("data: ")) continue;
        const data = JSON.parse(line.slice(6)) as T & {
          phase?: string;
          message?: string;
          error?: string;
        };
        if (data.phase === "error") {
          const detail =
            typeof (data as { detail?: string }).detail === "string"
              ? (data as { detail?: string }).detail
              : undefined;
          throw new Error(detail?.slice(0, 300) ?? data.error ?? "Request failed");
        }
        if (data.phase === "done") {
          result = data as T;
        } else if (data.phase === "cancelled") {
          throw new VoiceJobCancelledError(
            typeof data.message === "string" ? data.message : "Job stopped",
            data as Record<string, unknown>,
          );
        } else if (
          onProgress &&
          (data.message || data.step || (data.phase && data.phase !== "log"))
        ) {
          onProgress(data as SseProgress);
        }
      }
    }
  }

  if (signal?.aborted) {
    throw new VoiceJobCancelledError();
  }
  if (!result) throw new Error("Server ended the stream without a result");
  return result;
}