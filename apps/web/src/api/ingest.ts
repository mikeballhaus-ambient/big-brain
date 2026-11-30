import type {
  IngestChunking,
  IngestCommitResponse,
  IngestPreviewResponse,
  IngestSuggestResponse,
} from "@big-brain/shared";

export async function suggestParse(
  sourceId: string,
): Promise<IngestSuggestResponse> {
  const res = await fetch(
    `/api/v1/sources/${encodeURIComponent(sourceId)}/suggest`,
    { method: "POST" },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `suggest ${res.status}`);
  }
  return res.json() as Promise<IngestSuggestResponse>;
}

export async function previewIngest(
  sourceId: string,
  chunking?: Partial<IngestChunking>,
): Promise<IngestPreviewResponse> {
  const res = await fetch(
    `/api/v1/sources/${encodeURIComponent(sourceId)}/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chunking }),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `preview ${res.status}`);
  }
  return res.json() as Promise<IngestPreviewResponse>;
}

export async function commitIngest(
  sourceId: string,
  chunking?: Partial<IngestChunking>,
): Promise<IngestCommitResponse> {
  const res = await fetch(
    `/api/v1/sources/${encodeURIComponent(sourceId)}/commit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chunking }),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `commit ${res.status}`);
  }
  return res.json() as Promise<IngestCommitResponse>;
}