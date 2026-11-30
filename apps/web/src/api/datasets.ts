import type { CreateDatasetRequest, Dataset, DeleteDatasetRequest } from "@big-brain/shared";

export async function fetchDatasets(): Promise<Dataset[]> {
  const res = await fetch("/api/v1/datasets");
  if (!res.ok) throw new Error(`datasets list ${res.status}`);
  const body = (await res.json()) as { datasets: Dataset[] };
  return body.datasets;
}

export async function fetchDataset(id: string): Promise<Dataset> {
  const res = await fetch(`/api/v1/datasets/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`dataset ${res.status}`);
  return res.json() as Promise<Dataset>;
}

export async function createDataset(
  body: CreateDatasetRequest,
): Promise<Dataset> {
  const res = await fetch("/api/v1/datasets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `create dataset ${res.status}`);
  }
  return res.json() as Promise<Dataset>;
}

export async function deleteDataset(
  id: string,
  body: DeleteDatasetRequest,
): Promise<{ deleted: true; id: string }> {
  const res = await fetch(`/api/v1/datasets/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `delete dataset ${res.status}`);
  }
  return res.json() as Promise<{ deleted: true; id: string }>;
}