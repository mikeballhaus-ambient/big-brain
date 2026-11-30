import type { ApiRequestHeader } from "@big-brain/shared";
import Parser from "rss-parser";
import type { SafeFetchOptions } from "../fetch/safe-url-fetch.js";
import { validateUrlForFetch } from "../fetch/safe-url-fetch.js";
import {
  apiRequestHeadersToFetchRecord,
  normalizeApiRequestHeaders,
} from "./api-request-headers.js";

export type FeedSnapshotConfig = {
  url: string;
  maxEntries: number;
  headers?: ApiRequestHeader[];
  authorization?: string;
};

export type FeedSnapshotResult = {
  finalUrl: string;
  text: string;
  bytes: number;
  entryCount: number;
  feedTitle?: string;
  feedFormat: "rss" | "atom" | "unknown";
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

function detectFeedFormat(xml: string): "rss" | "atom" | "unknown" {
  const head = xml.slice(0, 2000).toLowerCase();
  if (head.includes("<feed")) return "atom";
  if (head.includes("<rss")) return "rss";
  return "unknown";
}

function entriesToText(
  feed: Parser.Output<unknown>,
  maxEntries: number,
): { text: string; entryCount: number; feedTitle?: string } {
  const items = feed.items ?? [];
  const take = items.slice(0, maxEntries);
  const meta: string[] = [];
  if (feed.title) meta.push(`Feed title: ${feed.title}`);
  if (feed.description) meta.push(`Description: ${feed.description}`);
  if (feed.link) meta.push(`Link: ${feed.link}`);
  const blocks: string[] = [];
  for (let i = 0; i < take.length; i++) {
    const item = take[i]!;
    const lines: string[] = [`## Entry ${i + 1}`];
    if (item.title) lines.push(`Title: ${item.title}`);
    if (item.pubDate) lines.push(`Published: ${item.pubDate}`);
    if (item.link) lines.push(`Link: ${item.link}`);
    const author = (item as { author?: string; creator?: string }).author
      ?? (item as { creator?: string }).creator;
    if (author) lines.push(`Author: ${author}`);
    const body =
      item.contentSnippet?.trim() ||
      item.content?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() ||
      item.summary?.trim() ||
      "";
    if (body) lines.push("", body);
    blocks.push(lines.join("\n"));
  }
  const text = [...meta, ...blocks].join("\n\n").trim();
  return { text, entryCount: take.length, feedTitle: feed.title };
}

async function fetchFeedXml(
  rawUrl: string,
  options: SafeFetchOptions,
  requestHeaders: ApiRequestHeader[],
): Promise<{ finalUrl: string; xml: string; bytes: number }> {
  const allowlist = options.allowlistHosts ?? [];
  let current = await validateUrlForFetch(
    rawUrl,
    options.allowHttp,
    allowlist,
  );
  let redirects = 0;
  const headers = apiRequestHeadersToFetchRecord(requestHeaders, {
    Accept:
      "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    "User-Agent": "BigBrainFeedSnapshot/1.0",
  });

  let res: Response;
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
      throw new Error(`Feed fetch failed with HTTP ${res.status}`);
    }
    break;
  }

  const { bytes, truncated } = await readBodyLimited(res, options.maxBytes);
  if (truncated) {
    throw new Error("Feed response exceeded size limit");
  }
  const xml = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!xml.trim()) throw new Error("Feed response was empty");
  return { finalUrl: current.toString(), xml, bytes: bytes.byteLength };
}

export async function fetchFeedSnapshot(
  config: FeedSnapshotConfig,
  options: SafeFetchOptions,
): Promise<FeedSnapshotResult> {
  const requestHeaders = normalizeApiRequestHeaders(
    config.headers,
    config.authorization,
  );
  const { finalUrl, xml, bytes } = await fetchFeedXml(
    config.url,
    options,
    requestHeaders,
  );
  const feedFormat = detectFeedFormat(xml);
  if (feedFormat === "unknown") {
    throw new Error("URL did not return a recognizable RSS or Atom feed");
  }

  const parser = new Parser();
  let feed: Parser.Output<unknown>;
  try {
    feed = await parser.parseString(xml);
  } catch {
    throw new Error("Failed to parse RSS or Atom feed XML");
  }

  const { text, entryCount, feedTitle } = entriesToText(feed, config.maxEntries);
  if (!text || entryCount === 0) {
    throw new Error("Feed contained no entries to snapshot");
  }

  return {
    finalUrl,
    text,
    bytes,
    entryCount,
    feedTitle,
    feedFormat,
  };
}