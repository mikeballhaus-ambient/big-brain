/** Pretty-print tool `resultPreview` when it is (or contains) JSON; never ellipsize in the UI. */
export function formatToolResultPreview(raw: string): {
  kind: "json" | "text";
  display: string;
  parseFailed?: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: "text", display: raw };

  const tryParse = (candidate: string) => {
    try {
      return JSON.stringify(JSON.parse(candidate), null, 2);
    } catch {
      return null;
    }
  };

  const whole = tryParse(trimmed);
  if (whole) return { kind: "json", display: whole };

  const jsonStart = trimmed.search(/[\[{]/);
  if (jsonStart >= 0) {
    const prefix = trimmed.slice(0, jsonStart).trimEnd();
    const body = trimmed.slice(jsonStart);
    const pretty = tryParse(body);
    if (pretty) {
      return {
        kind: "json",
        display: prefix ? `${prefix}\n${pretty}` : pretty,
      };
    }
  }

  return { kind: "text", display: raw };
}