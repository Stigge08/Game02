/** World-space horizontal bearing toward the source, using the player's yaw convention. */
export function damageBearing(x: number, z: number): number | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.hypot(x, z) < 1e-4) return undefined;
  return Math.atan2(x, -z);
}
