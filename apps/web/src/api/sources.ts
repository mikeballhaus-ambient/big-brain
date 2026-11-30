import type {
  ApiPreviewResponse,
  ApiSourceRequest,
  FeedPreviewResponse,
  FeedSourceRequest,
  GitPreviewResponse,
  GitSourceRequest,
  Source,
  SqliteSetResponse,
  SqliteSourceSummary,
  UrlPreviewResponse,
  UrlSourceRequest,
} from "@big-brain/shared";

export async function fetchSources(datasetId: string): Promise<Source[]> {
  const res = await fetch(`/api/v1/datasets/${encodeURIComponent(datasetId)}/sources`);
  if (!res.ok) throw new Error(`sources ${res.status}`);
  const body = (await res.json()) as { sources: Source[] };
  return body.sources;
}

export async function previewUrlSource(
  datasetId: string,
  body: UrlSourceRequest,
): Promise<UrlPreviewResponse> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/url/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `preview ${res.status}`);
  }
  return res.json() as Promise<UrlPreviewResponse>;
}

export async function previewApiSource(
  datasetId: string,
  body: ApiSourceRequest,
): Promise<ApiPreviewResponse> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/api/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `preview ${res.status}`);
  }
  return res.json() as Promise<ApiPreviewResponse>;
}

export async function addApiSource(
  datasetId: string,
  body: ApiSourceRequest,
): Promise<Source> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/api`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `add api ${res.status}`);
  }
  return res.json() as Promise<Source>;
}

export async function previewGitSource(
  datasetId: string,
  body: GitSourceRequest,
): Promise<GitPreviewResponse> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/git/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `preview ${res.status}`);
  }
  return res.json() as Promise<GitPreviewResponse>;
}

export async function addGitSource(
  datasetId: string,
  body: GitSourceRequest,
): Promise<Source> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/git`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `add git ${res.status}`);
  }
  return res.json() as Promise<Source>;
}

export async function previewFeedSource(
  datasetId: string,
  body: FeedSourceRequest,
): Promise<FeedPreviewResponse> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/feed/preview`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `preview ${res.status}`);
  }
  return res.json() as Promise<FeedPreviewResponse>;
}

export async function addFeedSource(
  datasetId: string,
  body: FeedSourceRequest,
): Promise<Source> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/feed`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `add feed ${res.status}`);
  }
  return res.json() as Promise<Source>;
}

export async function addUrlSource(
  datasetId: string,
  body: UrlSourceRequest,
): Promise<Source> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `add url ${res.status}`);
  }
  return res.json() as Promise<Source>;
}

export async function addFileSource(
  datasetId: string,
  file: File,
): Promise<Source> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/file`,
    { method: "POST", body: form },
  );
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    source?: Source;
  };
  if (!res.ok) {
    throw new Error(data.error ?? `upload ${res.status}`);
  }
  return data as Source;
}

export async function addSqliteSource(
  datasetId: string,
  file: File,
): Promise<SqliteSourceSummary> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sources/sqlite`,
    { method: "POST", body: form },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `sqlite upload ${res.status}`);
  }
  return res.json() as Promise<SqliteSourceSummary>;
}

export async function listSqliteTables(sourceId: string): Promise<SqliteSourceSummary> {
  const res = await fetch(
    `/api/v1/sources/${encodeURIComponent(sourceId)}/sqlite/list-tables`,
    { method: "POST" },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `list tables ${res.status}`);
  }
  return res.json() as Promise<SqliteSourceSummary>;
}

export async function buildSqliteIngestText(
  sourceId: string,
): Promise<SqliteSourceSummary> {
  const res = await fetch(
    `/api/v1/sources/${encodeURIComponent(sourceId)}/sqlite/build-ingest-text`,
    { method: "POST" },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `build ingest text ${res.status}`);
  }
  return res.json() as Promise<SqliteSourceSummary>;
}

export async function patchSqliteTableSelection(
  sourceId: string,
  selectedTables: string[],
): Promise<SqliteSourceSummary> {
  const res = await fetch(
    `/api/v1/sources/${encodeURIComponent(sourceId)}/sqlite/tables`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selectedTables }),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `sqlite tables ${res.status}`);
  }
  return res.json() as Promise<SqliteSourceSummary>;
}

export async function processSqliteBatch(
  datasetId: string,
  sourceIds: string[],
): Promise<{ processedSourceIds: string[]; message: string }> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sqlite/process`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceIds }),
    },
  );
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `sqlite process ${res.status}`);
  }
  return res.json() as Promise<{ processedSourceIds: string[]; message: string }>;
}

export async function fetchSqliteSet(datasetId: string): Promise<SqliteSetResponse> {
  const res = await fetch(
    `/api/v1/datasets/${encodeURIComponent(datasetId)}/sqlite/set`,
  );
  if (!res.ok) throw new Error(`sqlite set ${res.status}`);
  return res.json() as Promise<SqliteSetResponse>;
}

export async function patchSourceLabel(
  sourceId: string,
  label: string,
): Promise<Source> {
  const res = await fetch(`/api/v1/sources/${encodeURIComponent(sourceId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `rename ${res.status}`);
  }
  return res.json() as Promise<Source>;
}

export async function deleteSource(sourceId: string): Promise<void> {
  const res = await fetch(`/api/v1/sources/${encodeURIComponent(sourceId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `delete source ${res.status}`);
  }
}