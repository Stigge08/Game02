/**
 * Imported runtime maps own their box roster on the server. Hide client-side
 * starter props that have no matching server snapshot; preserve local defaults
 * until an official-session snapshot is available.
 */
export function resolveServerBoxActive(
  snapshotActive: boolean | undefined,
  runtimeMapActive: boolean,
): boolean | undefined {
  if (snapshotActive !== undefined) return snapshotActive;
  return runtimeMapActive ? false : undefined;
}
