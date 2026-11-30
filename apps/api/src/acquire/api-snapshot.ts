import type { ApiRequestHeader, ApiSnapshotConfig } from "@big-brain/shared";
import type { SafeFetchOptions } from "../fetch/safe-url-fetch.js";
import {
  parseAndValidateUrl,
  validateUrlForFetch,
} from "../fetch/safe-url-fetch.js";
import { jsonRecordsToText, jsonSnapshotToText } from "./json-snapshot-text.js";
import {
  apiRequestHeadersToFetchRecord,
  normalizeApiRequestHeaders,
} from "./api-request-headers.js";

export type ApiSnapshotResult = {
  finalUrl: string;
  text: string;
  bytes: number;
  pagesFetched: number;
  recordCount: number;
};

async function readBodyLimited(
  res: Response,
  maxBytes: number,
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  const reader = res.body?.getReader();
  if (!reader) return { bytes: new Uint8Array(), truncated: false };
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    if (total + value.length > maxBytes) {
      const take = maxBytes - total;
      if (take > 0) chunks.push(value.slice(0, take));
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
    total += value.length;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  return { bytes, truncated };
}

async function fetchJsonPage(
  pageUrl: URL,
  options: SafeFetchOptions,
  requestHeaders: ApiRequestHeader[],
): Promise<{ finalUrl: string; json: unknown; bytes: number }> {
  const allowlist = options.allowlistHosts ?? [];
  let current = await validateUrlForFetch(
    pageUrl.toString(),
    options.allowHttp,
    allowlist,
  );
  let redirects = 0;
  let res: Response;

  const headers = apiRequestHeadersToFetchRecord(requestHeaders, {
    Accept: "application/json",
    "User-Agent": "BigBrainApiSnapshot/1.0",
  });

  for (;;) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      res = await fetch(current.toString(), {
        redirect: "manual",
        signal: controller.signal,
        headers,
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error(`Redirect ${res.status} without Location header`);
      if (redirects >= options.maxRedirects) {
        throw new Error("Too many redirects");
      }
      redirects += 1;
      const next = new URL(loc, current);
      current = await validateUrlForFetch(
        next.toString(),
        options.allowHttp,
        allowlist,
      );
      continue;
    }

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          `API returned HTTP ${res.status} — check URL and request headers (e.g. API key or Authorization)`,
        );
      }
      throw new Error(`API fetch failed with HTTP ${res.status}`);
    }
    break;
  }

  const { bytes, truncated } = await readBodyLimited(res, options.maxBytes);
  if (truncated) {
    throw new Error("API response exceeded size limit");
  }
  const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  let json: unknown;
  try {
    json = JSON.parse(decoded) as unknown;
  } catch {
    throw new Error("Response is not valid JSON");
  }
  return { finalUrl: current.toString(), json, bytes: bytes.byteLength };
}

function recordsFromPage(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  if (typeof json === "object" && json !== null) {
    const items = (json as Record<string, unknown>).items;
    if (Array.isArray(items)) return items;
    return [json];
  }
  return [json];
}

export async function fetchApiSnapshot(
  config: ApiSnapshotConfig,
  options: SafeFetchOptions,
): Promise<ApiSnapshotResult> {
  const base = parseAndValidateUrl(config.url, options.allowHttp);
  const requestHeaders = normalizeApiRequestHeaders(
    config.headers,
    config.authorization,
  );
  const texts: string[] = [];
  let totalBytes = 0;
  let totalRecords = 0;
  let finalUrl = config.url;
  let pagesFetched = 0;

  for (let page = 1; page <= config.maxPages; page++) {
    const pageUrl = new URL(base.toString());
    if (config.maxPages > 1 || page > 1) {
      pageUrl.searchParams.set(config.pageQueryParam, String(page));
      pageUrl.searchParams.set(config.limitQueryParam, String(config.pageSize));
    }

    const { finalUrl: fetchedUrl, json, bytes } = await fetchJsonPage(
      pageUrl,
      options,
      requestHeaders,
    );
    finalUrl = fetchedUrl;
    totalBytes += bytes;
    pagesFetched += 1;

    const records = recordsFromPage(json);
    if (records.length === 0) break;

    let text: string;
    if (Array.isArray(json)) {
      text = jsonRecordsToText(json, { pageLabel: page });
      totalRecords += json.length;
    } else if (
      typeof json === "object" &&
      json !== null &&
      Array.isArray((json as Record<string, unknown>).items) &&
      Object.keys(json as object).length > 1
    ) {
      const snap = jsonSnapshotToText(json);
      text = snap.text;
      totalRecords += snap.recordCount;
    } else {
      text = jsonRecordsToText(records, { pageLabel: page });
      totalRecords += records.length;
    }

    texts.push(text);

    if (records.length < config.pageSize) break;
  }

  const combined = texts.join("\n\n").trim();
  if (!combined) {
    throw new Error("API snapshot returned no records");
  }

  return {
    finalUrl,
    text: combined,
    bytes: totalBytes,
    pagesFetched,
    recordCount: totalRecords,
  };
}