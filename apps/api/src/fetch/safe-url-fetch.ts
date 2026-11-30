import dns from "node:dns/promises";
import net from "node:net";

export type SafeFetchOptions = {
  allowHttp: boolean;
  /** Lowercase hostnames exempt from private-IP DNS checks (empty in production). */
  allowlistHosts?: string[];
  maxBytes: number;
  timeoutMs: number;
  maxRedirects: number;
};

export type SafeFetchResult = {
  finalUrl: string;
  text: string;
  title?: string;
  bytes: number;
  contentType?: string;
};

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
]);

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(h)) return true;
  if (h.endsWith(".localhost")) return true;
  return false;
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".").map((x) => Number(x));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0;
}

function isPrivateIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n === null) return true;
  // Range checks (not bitmasks): JS bitwise ops truncate above 2^31-1.
  if (n >= 0x7f000000 && n <= 0x7fffffff) return true; // 127.0.0.0/8
  if (n >= 0x0a000000 && n <= 0x0affffff) return true; // 10.0.0.0/8
  if (n >= 0xac100000 && n <= 0xac1fffff) return true; // 172.16.0.0/12
  if (n >= 0xc0a80000 && n <= 0xc0a8ffff) return true; // 192.168.0.0/16
  if (n >= 0xa9fe0000 && n <= 0xa9feffff) return true; // 169.254.0.0/16 link-local
  if (n === 0) return true;
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::1") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // unique local
  if (lower.startsWith("fe80:")) return true; // link-local
  return false;
}

function isPrivateIp(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isPrivateIpv4(ip);
  if (kind === 6) return isPrivateIpv6(ip);
  return true;
}

async function assertPublicHostname(
  hostname: string,
  allowlistHosts: string[] = [],
): Promise<void> {
  const h = hostname.toLowerCase();
  if (allowlistHosts.includes(h)) return;
  if (isBlockedHostname(hostname)) {
    throw new Error("URL host is not allowed");
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error("URL resolves to a private address");
    return;
  }
  const results = await dns.lookup(hostname, { all: true, verbatim: true });
  if (results.length === 0) throw new Error("Could not resolve URL host");
  for (const r of results) {
    if (isPrivateIp(r.address)) {
      throw new Error("URL resolves to a private or local address");
    }
  }
}

export function parseAndValidateUrl(raw: string, allowHttp: boolean): URL {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Invalid URL");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URL must not include credentials");
  }
  if (parsed.protocol === "https:") return parsed;
  if (parsed.protocol === "http:" && allowHttp) return parsed;
  throw new Error("Only https URLs are allowed");
}

export async function validateUrlForFetch(
  raw: string,
  allowHttp: boolean,
  allowlistHosts: string[] = [],
): Promise<URL> {
  const parsed = parseAndValidateUrl(raw, allowHttp);
  await assertPublicHostname(parsed.hostname, allowlistHosts);
  return parsed;
}

export function htmlToText(html: string): { text: string; title?: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1]?.replace(/\s+/g, " ").trim();
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { text, title };
}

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

export async function fetchUrlAsText(
  rawUrl: string,
  options: SafeFetchOptions,
): Promise<SafeFetchResult> {
  const allowlist = options.allowlistHosts ?? [];
  let current = await validateUrlForFetch(
    rawUrl,
    options.allowHttp,
    allowlist,
  );
  let redirects = 0;
  let res: Response;

  for (;;) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      res = await fetch(current.toString(), {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
          "User-Agent": "BigBrainUrlFetch/1.0",
        },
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
      throw new Error(`Fetch failed with HTTP ${res.status}`);
    }
    break;
  }

  const contentType = res.headers.get("content-type") ?? undefined;
  const { bytes } = await readBodyLimited(res, options.maxBytes);
  const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);

  let text: string;
  let title: string | undefined;
  const isHtml = contentType?.includes("text/html") || decoded.includes("<html");
  if (isHtml) {
    const parsed = htmlToText(decoded);
    text = parsed.text;
    title = parsed.title;
  } else {
    text = decoded.trim();
  }

  return {
    finalUrl: current.toString(),
    text,
    title,
    bytes: bytes.byteLength,
    contentType,
  };
}