import type {
  ManifestVerify,
  OperationStatus,
  RuntimeConfig,
  WsEvent,
  ChatModelVariant,
} from "@big-brain/shared";

export type RuntimeStatus = {
  api: { ok: boolean; message?: string; latencyMs?: number };
  chroma: { ok: boolean; message?: string; latencyMs?: number };
  llm: {
    ok: boolean;
    message?: string;
    latencyMs?: number;
    models?: string[];
  };
  embed: {
    ok: boolean;
    message?: string;
    latencyMs?: number;
    models?: string[];
  };
  overall: "running" | "degraded" | "stopped" | "starting";
};

export type ChatVariantsResponse = {
  family: string;
  inferenceEngine: string;
  defaultId: string;
  activeId: string;
  variants: ChatModelVariant[];
};

export async function fetchRuntimeStatus(): Promise<RuntimeStatus> {
  const res = await fetch("/api/v1/runtime/status");
  if (!res.ok) {
    throw new Error(`status ${res.status}`);
  }
  return res.json() as Promise<RuntimeStatus>;
}

export async function fetchRuntimeConfig(): Promise<RuntimeConfig> {
  const res = await fetch("/api/v1/runtime/config");
  if (!res.ok) throw new Error(`config ${res.status}`);
  return res.json() as Promise<RuntimeConfig>;
}

export async function verifyManifest(): Promise<ManifestVerify> {
  const res = await fetch("/api/v1/runtime/manifest/verify");
  if (!res.ok) throw new Error(`manifest verify ${res.status}`);
  return res.json() as Promise<ManifestVerify>;
}

export async function fetchChatVariants(): Promise<ChatVariantsResponse> {
  const res = await fetch("/api/v1/runtime/chat-variants");
  if (!res.ok) throw new Error(`variants ${res.status}`);
  return res.json() as Promise<ChatVariantsResponse>;
}

export async function startLlm(): Promise<{ operationId: string }> {
  const res = await fetch("/api/v1/runtime/llm/start", { method: "POST" });
  if (!res.ok) throw new Error(`start ${res.status}`);
  return res.json() as Promise<{ operationId: string }>;
}

export async function stopLlm(): Promise<{ operationId: string }> {
  const res = await fetch("/api/v1/runtime/llm/stop", { method: "POST" });
  if (!res.ok) throw new Error(`stop ${res.status}`);
  return res.json() as Promise<{ operationId: string }>;
}

export async function restartLlm(): Promise<{ operationId: string }> {
  const res = await fetch("/api/v1/runtime/llm/restart", { method: "POST" });
  if (!res.ok) throw new Error(`restart ${res.status}`);
  return res.json() as Promise<{ operationId: string }>;
}

export function connectRuntimeWs(onEvent: (event: WsEvent) => void): () => void {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${window.location.host}/api/v1/ws`);

  ws.onmessage = (msg) => {
    try {
      const event = JSON.parse(msg.data as string) as WsEvent;
      onEvent(event);
    } catch {
      /* ignore */
    }
  };

  return () => {
    ws.close();
  };
}

export type { WsEvent, OperationStatus, RuntimeConfig };