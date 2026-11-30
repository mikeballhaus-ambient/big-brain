import type { ApiRequestHeader } from "@big-brain/shared";

/** Headers the client must not override on outbound fetch. */
const FORBIDDEN_HEADER_NAMES = new Set(
  [
    "accept-charset",
    "accept-encoding",
    "connection",
    "content-length",
    "cookie",
    "host",
    "origin",
    "referer",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
    "via",
  ].map((h) => h.toLowerCase()),
);

const FIELD_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

function stripControlChars(s: string): string {
  return s.replace(/[\r\n\u0000]/g, "");
}

function assertValidHeaderName(name: string): void {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 128) {
    throw new Error("Invalid request header name");
  }
  if (!FIELD_NAME_RE.test(trimmed)) {
    throw new Error(`Invalid request header name: ${trimmed}`);
  }
  if (FORBIDDEN_HEADER_NAMES.has(trimmed.toLowerCase())) {
    throw new Error(`Request header not allowed: ${trimmed}`);
  }
}

function legacyAuthorizationHeader(legacy?: string): ApiRequestHeader | undefined {
  const trimmed = legacy?.trim();
  if (!trimmed) return undefined;
  const value = trimmed.replace(/^authorization\s*:\s*/i, "").trim();
  if (!value) return undefined;
  return { name: "Authorization", value: stripControlChars(value) };
}

/**
 * Merge `headers` with deprecated single `authorization` field; validate and de-dupe (last wins).
 */
export function normalizeApiRequestHeaders(
  headers: ApiRequestHeader[] | undefined,
  legacyAuthorization?: string,
): ApiRequestHeader[] {
  const merged: ApiRequestHeader[] = [...(headers ?? [])];
  const legacy = legacyAuthorizationHeader(legacyAuthorization);
  if (legacy) {
    merged.push(legacy);
  }

  const byLower = new Map<string, ApiRequestHeader>();
  for (const raw of merged) {
    const name = raw.name.trim();
    if (!name) continue;
    assertValidHeaderName(name);
    const value = stripControlChars(raw.value.trim());
    if (!value) {
      throw new Error(`Request header ${name} requires a value`);
    }
    byLower.set(name.toLowerCase(), { name, value });
  }

  return [...byLower.values()];
}

export function apiRequestHeadersToFetchRecord(
  headers: ApiRequestHeader[],
  defaults: Record<string, string>,
): Record<string, string> {
  const out = { ...defaults };
  for (const h of normalizeApiRequestHeaders(headers)) {
    out[h.name] = h.value;
  }
  return out;
}