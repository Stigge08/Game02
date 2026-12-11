export function acceptFireRequest(
  lastRequestAt: number | undefined,
  now: number,
  shotsPerSecond: number,
  fireRateTolerance: number,
): boolean {
  if (!Number.isFinite(now) || shotsPerSecond <= 0) return false;
  if (lastRequestAt === undefined) return true;
  const elapsedRequired = (1000 / shotsPerSecond) * fireRateTolerance;
  return now - lastRequestAt >= elapsedRequired;
}

export function acceptExplosiveRequest(
  lastRequestAt: number | undefined,
  now: number,
  cooldownSeconds: number,
  fireRateTolerance: number,
): boolean {
  if (!Number.isFinite(now) || cooldownSeconds < 0) return false;
  if (lastRequestAt === undefined) return true;
  const elapsedRequired = cooldownSeconds * 1000 * fireRateTolerance;
  return now - lastRequestAt >= elapsedRequired;
}
