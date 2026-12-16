export function nextSelection(currentIds: readonly string[], id: string | undefined, additive: boolean): string[] {
  if (!additive) return id ? [id] : [];
  if (!id) return [...currentIds];
  return currentIds.includes(id) ? currentIds.filter((current) => current !== id) : [...currentIds, id];
}


export type SelectionScreenRect = { left: number; top: number; right: number; bottom: number };

export function intersectsScreenRect(a: SelectionScreenRect, b: SelectionScreenRect): boolean {
  return a.right >= b.left && a.left <= b.right && a.bottom >= b.top && a.top <= b.bottom;
}
