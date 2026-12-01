function slugFromDisplayName(displayName: string, maxLen = 48): string {
  return displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen);
}

function suggestWithPrefix(
  prefix: string,
  displayName: string,
  taken: readonly string[],
  fallbackSlug: string,
): string {
  const baseSlug = slugFromDisplayName(displayName) || fallbackSlug;
  const used = new Set(taken);
  for (let v = 1; v < 200; v++) {
    const id = `${prefix}${baseSlug}.v${v}`;
    if (!used.has(id)) return id;
  }
  return `${prefix}${baseSlug}.v${Date.now()}`;
}

/** Suggest a unique bb.program.* competence id from a display name. */
export function suggestProgramTemplateCompetenceId(
  displayName: string,
  taken: readonly string[],
): string {
  return suggestWithPrefix("bb.program.", displayName, taken, "template");
}

/** Suggest a unique bb.mcp.* competence id from a display name. */
export function suggestMcpCompetenceId(
  displayName: string,
  taken: readonly string[],
): string {
  return suggestWithPrefix("bb.mcp.", displayName, taken, "server");
}

/** Suggest a unique bb.dataset.* competence id (lab / user rows). */
export function suggestDatasetCompetenceId(
  displayName: string,
  taken: readonly string[],
): string {
  return suggestWithPrefix("bb.dataset.", displayName, taken, "dataset");
}