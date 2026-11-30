import type { IngestJob } from "@big-brain/shared";

export async function fetchDatasetJobs(datasetId: string): Promise<IngestJob[]> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/jobs`,
  );
  if (!res.ok) throw new Error(`jobs ${res.status}`);
  const body = (await res.json()) as { jobs: IngestJob[] };
  return body.jobs;
}

export async function fetchIngestJob(jobId: string): Promise<IngestJob> {
  const res = await fetch(`/api/v1/jobs/${encodeURIComponent(jobId)}`);
  if (!res.ok) throw new Error(`job ${res.status}`);
  return res.json() as Promise<IngestJob>;
}