import { suggestCompetenceId } from "@ecan-framework/core";

/** Suggest a unique bb.program.* competence id from a display name. */
export function suggestProgramTemplateCompetenceId(
  displayName: string,
  taken: readonly string[],
): string {
  return suggestCompetenceId({
    prefix: "bb.program.",
    displayName,
    taken,
    fallbackSlug: "template",
  });
}

/** Suggest a unique bb.mcp.* competence id from a display name. */
export function suggestMcpCompetenceId(
  displayName: string,
  taken: readonly string[],
): string {
  return suggestCompetenceId({
    prefix: "bb.mcp.",
    displayName,
    taken,
    fallbackSlug: "server",
  });
}

/** Suggest a unique bb.dataset.* competence id (lab / user rows). */
export function suggestDatasetCompetenceId(
  displayName: string,
  taken: readonly string[],
): string {
  return suggestCompetenceId({
    prefix: "bb.dataset.",
    displayName,
    taken,
    fallbackSlug: "dataset",
  });
}
