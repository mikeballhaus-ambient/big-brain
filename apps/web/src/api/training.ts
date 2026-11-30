import type {
  VoiceTrainingConfig,
  VoiceTrainingConfigPatch,
  VoiceTrainingStatus,
} from "@big-brain/shared";
import type { AgentProfile } from "@big-brain/shared";

export async function fetchTrainingStatus(): Promise<VoiceTrainingStatus> {
  const res = await fetch("/api/v1/training/status");
  if (!res.ok) throw new Error(`training status ${res.status}`);
  return res.json() as Promise<VoiceTrainingStatus>;
}

export async function patchVoiceTrainingConfig(
  patch: VoiceTrainingConfigPatch,
): Promise<{ config: VoiceTrainingConfig; status: VoiceTrainingStatus }> {
  const res = await fetch("/api/v1/training/voice-config", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `patch voice config ${res.status}`);
  }
  return res.json() as Promise<{
    config: VoiceTrainingConfig;
    status: VoiceTrainingStatus;
  }>;
}

export async function buildTrainingSft(): Promise<{
  ok: boolean;
  output: string;
  status: VoiceTrainingStatus;
}> {
  const res = await fetch("/api/v1/training/build-sft", { method: "POST" });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; stderr?: string };
    throw new Error(err.stderr ?? err.error ?? `build ${res.status}`);
  }
  return res.json() as Promise<{ ok: boolean; output: string; status: VoiceTrainingStatus }>;
}

export async function saveChatExamplesForTraining(jsonl: string): Promise<{
  ok: boolean;
  savedAs: string;
  status: VoiceTrainingStatus;
}> {
  const res = await fetch("/api/v1/training/save-chat-examples", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonl }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `save examples ${res.status}`);
  }
  return res.json() as Promise<{ ok: boolean; savedAs: string; status: VoiceTrainingStatus }>;
}

export async function runVoiceTraining(): Promise<{
  ok: boolean;
  output: string;
  status: VoiceTrainingStatus;
}> {
  const res = await fetch("/api/v1/training/run", { method: "POST" });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {
      error?: string;
      detail?: string;
      stderr?: string;
    };
    throw new Error(err.detail ?? err.error ?? err.stderr ?? `train ${res.status}`);
  }
  return res.json() as Promise<{ ok: boolean; output: string; status: VoiceTrainingStatus }>;
}

export async function mergeVoiceLora(): Promise<{
  ok: boolean;
  output: string;
  status: VoiceTrainingStatus;
}> {
  const res = await fetch("/api/v1/training/merge", { method: "POST" });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; stderr?: string };
    throw new Error(err.stderr ?? err.error ?? `merge ${res.status}`);
  }
  return res.json() as Promise<{ ok: boolean; output: string; status: VoiceTrainingStatus }>;
}

export async function syncCompanionVoicePrompt(): Promise<{
  updated: boolean;
  companion: AgentProfile;
  status: VoiceTrainingStatus;
}> {
  const res = await fetch("/api/v1/training/sync-companion-prompt", {
    method: "POST",
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `sync prompt ${res.status}`);
  }
  return res.json() as Promise<{
    updated: boolean;
    companion: AgentProfile;
    status: VoiceTrainingStatus;
  }>;
}