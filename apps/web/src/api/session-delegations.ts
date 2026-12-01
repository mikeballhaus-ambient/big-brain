import type { DelegationJudgeHold, SessionDelegation } from "@big-brain/shared";

export async function bindSessionDelegation(
  delegationId: string,
  childSessionId: string,
): Promise<{ delegation: SessionDelegation }> {
  const res = await fetch(
    `/api/v1/sessions/delegations/${encodeURIComponent(delegationId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ childSessionId }),
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`bind delegation ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<{ delegation: SessionDelegation }>;
}

export async function fetchDelegationHolds(
  parentSessionId: string,
): Promise<{ parentSessionId: string; holds: DelegationJudgeHold[] }> {
  const res = await fetch(
    `/api/v1/sessions/delegations/holds?parentSessionId=${encodeURIComponent(parentSessionId)}`,
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`delegation holds ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<{
    parentSessionId: string;
    holds: DelegationJudgeHold[];
  }>;
}

export async function approveDelegationHold(holdId: string): Promise<{
  delegation: SessionDelegation;
  holdId: string;
}> {
  const res = await fetch(
    `/api/v1/sessions/delegations/holds/${encodeURIComponent(holdId)}/approve`,
    { method: "POST" },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`approve hold ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<{
    delegation: SessionDelegation;
    holdId: string;
  }>;
}

export async function rejectDelegationHold(holdId: string): Promise<{
  hold: DelegationJudgeHold | null;
}> {
  const res = await fetch(
    `/api/v1/sessions/delegations/holds/${encodeURIComponent(holdId)}/reject`,
    { method: "POST" },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`reject hold ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json() as Promise<{ hold: DelegationJudgeHold | null }>;
}