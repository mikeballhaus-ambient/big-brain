/** Per-turn chat dataset scope (subset of agent-attached ids). */
export function ragDatasetIdsForRequest(
  attachedIds: string[],
  requested: string[] | undefined,
): string[] {
  if (requested === undefined) return attachedIds;
  const attached = new Set(attachedIds);
  return requested.filter((id) => attached.has(id));
}