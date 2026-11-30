import type {
  VoiceAdapter,
  VoiceExamplesResponse,
  VoiceRegistry,
} from "@big-brain/shared";
import { postJsonOrSse, type SseProgress } from "@/lib/read-sse-post";
import type { VoiceTrainingConfig } from "@big-brain/shared";

export async function fetchVoices(): Promise<VoiceRegistry> {
  const res = await fetch("/api/v1/voices");
  if (!res.ok) throw new Error(`voices ${res.status}`);
  return res.json() as Promise<VoiceRegistry>;
}

export async function createVoice(name: string): Promise<{
  voice: VoiceAdapter;
  registry: VoiceRegistry;
}> {
  const res = await fetch("/api/v1/voices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `create voice ${res.status}`);
  }
  return res.json() as Promise<{ voice: VoiceAdapter; registry: VoiceRegistry }>;
}

export async function patchVoice(
  voiceId: string,
  body: { name?: string; description?: string },
): Promise<{ voice: VoiceAdapter; registry: VoiceRegistry }> {
  const res = await fetch(`/api/v1/voices/${voiceId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `patch voice ${res.status}`);
  }
  return res.json() as Promise<{ voice: VoiceAdapter; registry: VoiceRegistry }>;
}

export async function improveVoiceDescription(
  voiceId: string,
  description: string,
): Promise<{
  description: string;
  voice: VoiceAdapter;
  registry: VoiceRegistry;
}> {
  const res = await fetch(`/api/v1/voices/${voiceId}/improve-description`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `improve description ${res.status}`);
  }
  return res.json() as Promise<{
    description: string;
    voice: VoiceAdapter;
    registry: VoiceRegistry;
  }>;
}

export async function generateVoiceDataset(
  voiceId: string,
  description: string,
  onProgress?: (event: { phase?: string; message?: string }) => void,
): Promise<{
  linesWritten: number;
  voice: VoiceAdapter;
  registry: VoiceRegistry;
}> {
  const result = await postJsonOrSse<{
    phase?: string;
    linesWritten: number;
    voice: VoiceAdapter;
    registry: VoiceRegistry;
  }>(`/api/v1/voices/${voiceId}/generate-dataset`, { description }, onProgress);

  return {
    linesWritten: result.linesWritten,
    voice: result.voice,
    registry: result.registry,
  };
}

export async function fetchVoiceExamples(voiceId: string): Promise<VoiceExamplesResponse> {
  const res = await fetch(`/api/v1/voices/${voiceId}/examples`);
  if (!res.ok) throw new Error(`load examples ${res.status}`);
  return res.json() as Promise<VoiceExamplesResponse>;
}

export async function replaceVoiceExamples(
  voiceId: string,
  jsonl: string,
): Promise<
  VoiceExamplesResponse & { voice: VoiceAdapter; registry: VoiceRegistry; lineCount: number }
> {
  const res = await fetch(`/api/v1/voices/${voiceId}/examples`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonl }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `save examples ${res.status}`);
  }
  return res.json() as Promise<
    VoiceExamplesResponse & { voice: VoiceAdapter; registry: VoiceRegistry; lineCount: number }
  >;
}

export async function saveVoiceExamples(
  voiceId: string,
  jsonl: string,
): Promise<{ voice: VoiceAdapter; registry: VoiceRegistry }> {
  const res = await fetch(`/api/v1/voices/${voiceId}/examples`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonl }),
  });
  if (!res.ok) throw new Error(`save examples ${res.status}`);
  return res.json() as Promise<{ voice: VoiceAdapter; registry: VoiceRegistry }>;
}

export async function prepareVoice(voiceId: string) {
  const res = await fetch(`/api/v1/voices/${voiceId}/prepare`, { method: "POST" });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
    throw new Error(err.detail ?? err.error ?? `prepare ${res.status}`);
  }
  return res.json() as Promise<{ voice: VoiceAdapter; registry: VoiceRegistry }>;
}

export async function trainVoice(
  voiceId: string,
  onProgress?: (event: SseProgress) => void,
  signal?: AbortSignal,
): Promise<{ voice: VoiceAdapter; registry: VoiceRegistry }> {
  return postJsonOrSse<{ voice: VoiceAdapter; registry: VoiceRegistry }>(
    `/api/v1/voices/${voiceId}/train`,
    {},
    onProgress,
    signal,
  );
}

export async function installVoice(
  voiceId: string,
  onProgress?: (event: SseProgress) => void,
  signal?: AbortSignal,
): Promise<{ voice: VoiceAdapter; registry: VoiceRegistry }> {
  return postJsonOrSse<{ voice: VoiceAdapter; registry: VoiceRegistry }>(
    `/api/v1/voices/${voiceId}/install`,
    {},
    onProgress,
    signal,
  );
}

export async function cancelVoiceJob(
  voiceId: string,
  job: "train" | "install",
): Promise<{ registry: VoiceRegistry; stopped: boolean }> {
  const res = await fetch(`/api/v1/voices/${voiceId}/cancel-job`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ job }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `cancel ${res.status}`);
  }
  return res.json() as Promise<{ registry: VoiceRegistry; stopped: boolean }>;
}

export async function activateVoice(voiceId: string): Promise<{
  voice: VoiceAdapter;
  config: VoiceTrainingConfig;
  registry: VoiceRegistry;
  companion: import("@big-brain/shared").AgentProfile;
}> {
  const res = await fetch(`/api/v1/voices/${voiceId}/activate`, {
    method: "POST",
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `activate voice ${res.status}`);
  }
  return res.json() as Promise<{
    voice: VoiceAdapter;
    config: VoiceTrainingConfig;
    registry: VoiceRegistry;
    companion: import("@big-brain/shared").AgentProfile;
  }>;
}

export async function useVoice(voiceId: string): Promise<{
  voice: VoiceAdapter;
  config: VoiceTrainingConfig;
  registry: VoiceRegistry;
  companion: import("@big-brain/shared").AgentProfile;
}> {
  const res = await fetch(`/api/v1/voices/${voiceId}/use`, { method: "POST" });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `use voice ${res.status}`);
  }
  return res.json() as Promise<{
    voice: VoiceAdapter;
    config: VoiceTrainingConfig;
    registry: VoiceRegistry;
    companion: import("@big-brain/shared").AgentProfile;
  }>;
}

export async function deleteVoice(
  voiceId: string,
): Promise<{ registry: VoiceRegistry; warnings?: string[] }> {
  const res = await fetch(`/api/v1/voices/${voiceId}`, { method: "DELETE" });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new Error(err.error ?? err.message ?? `delete voice ${res.status}`);
  }
  return res.json() as Promise<{ registry: VoiceRegistry; warnings?: string[] }>;
}

export async function useDefaultVoice(): Promise<{
  config: VoiceTrainingConfig;
  registry: VoiceRegistry;
  companion: import("@big-brain/shared").AgentProfile;
}> {
  const res = await fetch("/api/v1/voices/use-default", { method: "POST" });
  if (!res.ok) throw new Error(`use default ${res.status}`);
  return res.json() as Promise<{
    config: VoiceTrainingConfig;
    registry: VoiceRegistry;
    companion: import("@big-brain/shared").AgentProfile;
  }>;
}

export function voiceStatusLabel(status: VoiceAdapter["status"]): string {
  const map: Record<VoiceAdapter["status"], string> = {
    draft: "Getting started",
    ready_to_train: "Ready to train",
    training: "Training…",
    trained: "Trained — install next",
    installing: "Installing…",
    ready: "Ready to use",
    failed: "Something went wrong",
  };
  return map[status];
}