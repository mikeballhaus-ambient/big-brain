/** Turn JSON API snapshot bytes into deterministic ingest text. */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function flattenRecord(prefix: string, row: Record<string, unknown>): string {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(row)) {
    if (value === null || value === undefined) continue;
    const label = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "object" && !Array.isArray(value)) {
      lines.push(flattenRecord(label, value as Record<string, unknown>));
    } else {
      lines.push(`${label}: ${String(value)}`);
    }
  }
  return lines.join("\n");
}

export function jsonRecordsToText(
  records: unknown[],
  options?: { pageLabel?: number },
): string {
  const parts: string[] = [];
  if (options?.pageLabel !== undefined) {
    parts.push(`--- API page ${options.pageLabel} ---\n`);
  }
  records.forEach((row, index) => {
    if (isRecord(row)) {
      parts.push(`## Record ${index + 1}\n${flattenRecord("", row)}`);
    } else {
      parts.push(`## Record ${index + 1}\n${JSON.stringify(row)}`);
    }
  });
  return parts.join("\n\n");
}

export function jsonSnapshotToText(parsed: unknown): {
  text: string;
  recordCount: number;
} {
  if (Array.isArray(parsed)) {
    return {
      text: jsonRecordsToText(parsed),
      recordCount: parsed.length,
    };
  }
  if (isRecord(parsed)) {
    const items = parsed.items;
    if (Array.isArray(items)) {
      const meta = { ...parsed };
      delete meta.items;
      const header =
        Object.keys(meta).length > 0
          ? `API metadata:\n${flattenRecord("", meta)}\n\n`
          : "";
      const body = jsonRecordsToText(items);
      return { text: `${header}${body}`.trim(), recordCount: items.length };
    }
    return {
      text: flattenRecord("", parsed),
      recordCount: 1,
    };
  }
  return { text: JSON.stringify(parsed, null, 2), recordCount: 0 };
}