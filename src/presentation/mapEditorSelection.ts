export function nextSelection(currentIds: readonly string[], id: string | undefined, additive: boolean): string[] {
  if (!additive) return id ? [id] : [];
  if (!id) return [...currentIds];
  return currentIds.includes(id) ? currentIds.filter((current) => current !== id) : [...currentIds, id];
}
