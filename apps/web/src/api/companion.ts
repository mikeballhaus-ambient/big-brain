import type {
  AgentProfile,
  CompanionPatchRequest,
  CompanionSummary,
} from "@big-brain/shared";

export async function fetchCompanion(): Promise<AgentProfile> {
  const res = await fetch("/api/v1/companion");
  if (!res.ok) throw new Error(`companion ${res.status}`);
  return res.json() as Promise<AgentProfile>;
}

export async function fetchCompanionSummary(): Promise<CompanionSummary> {
  const res = await fetch("/api/v1/companion/summary");
  if (!res.ok) throw new Error(`companion summary ${res.status}`);
  return res.json() as Promise<CompanionSummary>;
}

export async function patchCompanion(
  patch: CompanionPatchRequest,
): Promise<AgentProfile> {
  const res = await fetch("/api/v1/companion", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `companion patch ${res.status}`);
  }
  return res.json() as Promise<AgentProfile>;
}