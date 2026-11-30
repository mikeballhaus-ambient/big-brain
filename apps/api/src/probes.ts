async function probeUrl(
  url: string,
  init?: RequestInit,
  timeoutMs = 5000,
): Promise<{ ok: boolean; latencyMs: number; message?: string; body?: unknown }> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const latencyMs = Date.now() - start;
    let body: unknown;
    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      body = await res.json();
    }
    if (!res.ok) {
      return {
        ok: false,
        latencyMs,
        message: `HTTP ${res.status}`,
        body,
      };
    }
    return { ok: true, latencyMs, body };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : "probe failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeChroma(baseUrl: string) {
  const normalized = baseUrl.replace(/\/$/, "");
  return probeUrl(`${normalized}/api/v1/heartbeat`);
}

export async function probeLlm(v1BaseUrl: string) {
  const normalized = v1BaseUrl.replace(/\/$/, "");
  const result = await probeUrl(`${normalized}/models`);
  if (!result.ok || !result.body) {
    return result;
  }
  const list = result.body as { data?: { id?: string }[] };
  const models = (list.data ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === "string");
  return { ...result, models };
}