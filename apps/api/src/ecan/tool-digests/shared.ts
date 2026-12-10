/**
 * Shared digest helpers — redact + shape only.
 */
const SECRET_KEY =
  /^(?:password|secret|token|credential|api[_-]?key|authorization|auth)$/i;

export function isSecretKey(k: string): boolean {
  return SECRET_KEY.test(k);
}

export function asBoolOk(obj: Record<string, unknown>): boolean {
  return obj.ok !== false;
}

export function strField(
  obj: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v;
  }
  return undefined;
}

export function numField(
  obj: Record<string, unknown>,
  key: string,
): number | undefined {
  const v = obj[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

export function textFromToolBody(
  body: Record<string, unknown>,
): string | undefined {
  if (typeof body.content === "string") return body.content;
  if (typeof body.text === "string") return body.text;
  const structured = body.structured;
  if (structured && typeof structured === "object") {
    const s = structured as Record<string, unknown>;
    if (typeof s.content === "string") return s.content;
    if (typeof s.text === "string") return s.text;
  }
  return undefined;
}

export function digestSummaryLead(
  toolName: string,
  path?: string,
  insert?: string,
): string {
  const at = path?.trim() ? ` @${path.trim()}` : "";
  return `${toolName}${at}${insert ?? ""}`;
}

export type DigestEvidenceMarkers = { begin: string; end: string };

export function formatDigestEvidenceBlock(
  lead: string,
  content: string,
  markers: DigestEvidenceMarkers,
): string {
  return `${lead}\n${markers.begin}\n${content}\n${markers.end}`;
}

/** Parse MCP directory listing text into entry rows. */
export function entriesFromDirText(
  text: string,
): { path?: string; type?: string }[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: { path?: string; type?: string }[] = [];
  for (const line of lines.slice(0, 80)) {
    if (/^\[DIR\]/i.test(line) || /\/$/.test(line)) {
      out.push({
        path: line.replace(/^\[DIR\]\s*/i, "").replace(/\/$/, ""),
        type: "directory",
      });
    } else if (/^\[FILE\]/i.test(line)) {
      out.push({
        path: line.replace(/^\[FILE\]\s*/i, ""),
        type: "file",
      });
    } else {
      out.push({ path: line });
    }
  }
  return out;
}
